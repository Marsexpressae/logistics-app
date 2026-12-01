"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Camera, Download, FileText, Image as ImageIcon, Plus, Trash2, Upload } from "lucide-react";
import { Button, Card, ErrorMessage } from "@/components/ui/form";
import { askText } from "@/lib/ask";
import { fileSize, formatDate } from "@/lib/format";
import { useQuery } from "@/lib/hooks";
import { shrinkImage } from "@/lib/image";
import { supabase } from "@/lib/supabase";

type FormFile = { id: string; path: string; file_name: string | null; content_type: string; uploaded_by_name: string | null; created_at: string };

const MAX_FILES = 5;
const MAX_PDF_BYTES = 10 * 1024 * 1024; // the private store refuses anything bigger
const STORE = "return-forms";

/**
 * The signed return form: a photo or scan of the form the customer signed, added once the return is completed (up to 5 files, photos or PDF).
 * Photos are shrunk first, like the ID photos. People who hand over (canUpload) add files; managers (canRemove) can remove one.
 * Files come in three ways, all through addFiles (one set of checks): the button, Ctrl+V (a copied file or a screenshot) and drag and drop.
 * The files sit in a private store: each one opens through a link that expires after 10 minutes.
 */
export default function SignedFormCard({ returnId, canUpload, canRemove }: { returnId: string; canUpload: boolean; canRemove: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const files = useQuery<FormFile[]>(() => supabase.from("return_form_files").select("*").eq("return_id", returnId).order("created_at") as never, [returnId]);
  const urls = useQuery<Record<string, string>>(
    async () => {
      const paths = (files.data ?? []).map((f) => f.path);
      if (!paths.length) return { data: {}, error: null };
      const { data, error } = await supabase.storage.from(STORE).createSignedUrls(paths, 600);
      return { data: Object.fromEntries((data ?? []).map((d) => [d.path ?? "", d.signedUrl ?? ""])), error };
    },
    [files.data]
  );
  // the size of each stored file (the list is read from the private store; a missing size just shows nothing)
  const sizes = useQuery<Record<string, number>>(
    async () => {
      if (!files.data?.length) return { data: {}, error: null };
      const { data, error } = await supabase.storage.from(STORE).list(returnId);
      return { data: Object.fromEntries((data ?? []).map((o) => [`${returnId}/${o.name}`, Number(o.metadata?.size ?? 0)])), error: error ? { message: error.message } : null };
    },
    [files.data]
  );
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null); // "Saving 2 of 3…" while files are going up
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const list = files.data ?? [];
  const room = MAX_FILES - list.length;
  const mayAdd = canUpload && room > 0;

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    void addFiles(picked, false);
  }

  async function addFiles(picked: File[], fromClipboard: boolean) {
    if (!picked.length || busy || !mayAdd) return;
    if (picked.length > room) return setError(`A return can hold up to ${MAX_FILES} files. You can add ${room} more.`);
    setBusy(true);
    setError(null);
    setNote(null);
    for (const [i, file] of picked.entries()) {
      const pdf = file.type === "application/pdf";
      if (!pdf && !file.type.startsWith("image/")) {
        setError("Add a photo or a PDF file.");
        break;
      }
      if (pdf && file.size > MAX_PDF_BYTES) {
        setError("That PDF is bigger than 10 MB. Scan it again at a lower quality.");
        break;
      }
      const big = file.size > 2 * 1024 * 1024 ? ` (${fileSize(file.size)})` : ""; // say so when a file is heavy: it takes a while on a slow connection
      setProgress(picked.length > 1 ? `Saving ${i + 1} of ${picked.length}${big}…` : `Saving${big}…`);
      try {
        const blob = pdf ? file : await shrinkImage(file);
        const type = pdf ? "application/pdf" : "image/jpeg";
        const path = `${returnId}/${crypto.randomUUID()}.${pdf ? "pdf" : "jpg"}`;
        const up = await supabase.storage.from(STORE).upload(path, blob, { contentType: type });
        if (up.error) throw new Error(up.error.message);
        const { error } = await supabase.rpc("add_return_form_file", { p_return_id: returnId, p_path: path, p_file_name: file.name, p_content_type: type });
        if (error) {
          await supabase.storage.from(STORE).remove([path]); // the file never got a record: do not leave it behind
          throw new Error(error.message);
        }
      } catch (err) {
        setError(`The file could not be saved: ${(err as Error).message}`);
        setProgress(null);
        return setBusy(false);
      }
    }
    setProgress(null);
    setBusy(false);
    if (fromClipboard) setNote("Added from the clipboard");
    files.reload();
  }

  // Ctrl+V anywhere on the page adds a copied file or screenshot, unless the person is typing in a box or a dialog is open.
  const paste = useRef<(e: ClipboardEvent) => void>(() => {});
  useEffect(() => {
    paste.current = (e) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
      const got = Array.from(e.clipboardData?.files ?? []);
      if (!got.length || typing || document.querySelector("dialog[open]") || !mayAdd) return;
      e.preventDefault();
      void addFiles(got, true);
    };
  });
  useEffect(() => {
    const listener = (e: ClipboardEvent) => paste.current(e);
    document.addEventListener("paste", listener);
    return () => document.removeEventListener("paste", listener);
  }, []);

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const onDragOver = (e: DragEvent) => {
    if (!mayAdd || !hasFiles(e)) return;
    e.preventDefault();
    setDragging(true);
  };
  const onDragLeave = (e: DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
  };
  const onDrop = (e: DragEvent) => {
    if (!mayAdd || !hasFiles(e)) return;
    e.preventDefault();
    setDragging(false);
    void addFiles(Array.from(e.dataTransfer.files), false);
  };

  async function remove(f: FormFile) {
    const reason = await askText({
      title: "Remove this file?",
      message: "The file is deleted. The reason is recorded on the booking.",
      field: { label: "Reason", multiline: true },
      confirmLabel: "Remove file",
      danger: true,
    });
    if (!reason?.trim()) return;
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc("remove_return_form_file", { p_id: f.id, p_reason: reason });
    if (error) setError(error.message);
    else if (data) await supabase.storage.from(STORE).remove([data as string]);
    setBusy(false);
    files.reload();
  }

  return (
    <div onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop} className="print:hidden">
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Proof of Return</h2>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${list.length ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
          {list.length ? `${list.length} ${list.length === 1 ? "file" : "files"}` : "Not uploaded yet"}
        </span>
      </div>
      <ErrorMessage message={files.error ?? urls.error ?? error} />
      {progress && (
        <p role="status" className="mb-3 text-sm text-slate-700">
          {progress}
        </p>
      )}
      {note && (
        <p role="status" className="mb-3 text-sm text-green-800">
          {note}
        </p>
      )}
      {!list.length && !canUpload && <p className="mb-3 text-sm text-slate-700">Nobody has added the proof of return yet.</p>}
      {list.length > 0 && (
        <ul className="mb-3 divide-y divide-slate-100">
          {list.map((f, i) => {
            const pdf = f.content_type === "application/pdf";
            const url = urls.data?.[f.path];
            const Icon = pdf ? FileText : ImageIcon;
            return (
              <li key={f.id} className="flex items-center gap-3 py-2">
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base text-slate-900">{pdf ? f.file_name || "PDF file" : `Page ${i + 1} · photo`}</span>
                  <span className="block text-sm text-slate-600">
                    Added by {f.uploaded_by_name ?? "a colleague"}, {formatDate(f.created_at)}
                    {sizes.data?.[f.path] ? ` · ${fileSize(sizes.data[f.path])}` : ""}
                  </span>
                </span>
                {url && (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-md border border-slate-300 px-4 text-sm font-medium text-brand-700 hover:bg-slate-50">
                    View
                  </a>
                )}
                {canRemove && (
                  <Button variant="secondary" onClick={() => remove(f)} disabled={busy} aria-label={`Remove file ${i + 1}`}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mayAdd && (
        <div
          className={`flex flex-col items-center gap-2 rounded-xl border-dashed p-4 text-center coarse:border-0 coarse:p-0 ${
            dragging ? "border-2 border-blue-600 bg-blue-50 py-7" : "border-2 border-slate-300"
          }`}
        >
          {dragging ? (
            <>
              <Download className="h-7 w-7 text-blue-700" aria-hidden="true" />
              <p className="text-base font-medium text-blue-800">Drop the file to add it</p>
            </>
          ) : (
            <>
              {!list.length && <Upload className="h-7 w-7 text-slate-500 coarse:hidden" aria-hidden="true" />}
              <p className="text-base font-medium text-slate-900 coarse:hidden">
                {list.length ? "Drop or paste another page here, or" : "Drag the proof of return here, or press Ctrl+V to paste it"}
              </p>
              {!list.length && <p className="text-sm text-slate-700">Photos and PDFs, up to 5 files.</p>}
              <input ref={input} type="file" multiple hidden accept="image/jpeg,image/png,image/webp,application/pdf" onChange={onPick} />
              <Button size={list.length ? undefined : "large"} variant={list.length ? "secondary" : "primary"} onClick={() => input.current?.click()} disabled={busy}>
                {list.length ? <Plus className="h-5 w-5" aria-hidden="true" /> : <Camera className="h-6 w-6" aria-hidden="true" />}
                {busy ? (progress ?? "Saving…") : list.length ? "Add another page" : "Take photo or upload"}
              </Button>
            </>
          )}
        </div>
      )}
      {canUpload && room <= 0 && <p className="text-sm text-slate-700">All {MAX_FILES} files are added.</p>}
    </Card>
    </div>
  );
}

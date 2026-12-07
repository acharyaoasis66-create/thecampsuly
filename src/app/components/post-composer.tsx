"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { createPost } from "../social-actions";
import type { SocialActionResult } from "../social-actions";

const imageExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

const postTypes = [
  ["text", "Note"],
  ["question", "Question"],
  ["achievement", "Achievement"],
  ["project", "Project"],
  ["image", "Photo"],
  ["link", "Link"],
  ["poll", "Poll"],
] as const;

type ComposerPostType = (typeof postTypes)[number][0];
type PostDraft = {
  postType: ComposerPostType;
  content: string;
  linkUrl: string;
  audience: "public" | "followers";
  pollOptions: string[];
};

function readPostDraft(value: unknown): PostDraft | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  if (!("postType" in value) || !("content" in value) || !("linkUrl" in value) || !("audience" in value) || !("pollOptions" in value)) {
    return null;
  }
  const postType = postTypes.find(([type]) => type === value.postType)?.[0];
  if (
    !postType ||
    typeof value.content !== "string" ||
    value.content.length > 3000 ||
    typeof value.linkUrl !== "string" ||
    (value.audience !== "public" && value.audience !== "followers") ||
    !Array.isArray(value.pollOptions) ||
    value.pollOptions.length < 2 ||
    value.pollOptions.length > 6 ||
    !value.pollOptions.every((option) => typeof option === "string")
  ) {
    return null;
  }
  return {
    postType,
    content: value.content,
    linkUrl: value.linkUrl,
    audience: value.audience,
    pollOptions: value.pollOptions,
  };
}

export interface PostComposerProps {
  readonly userId: string;
  readonly isPublic: boolean;
}

export function PostComposer({
  userId,
  isPublic,
}: PostComposerProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const submissionActiveRef = useRef(false);
  const optimisticMediaUrlsRef = useRef(new Map<string, string[]>());
  const optimisticMediaTimersRef = useRef(new Set<number>());
  const [isOpen, setIsOpen] = useState(false);
  const [postType, setPostType] = useState<ComposerPostType>("text");
  const [content, setContent] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [audience, setAudience] = useState<"public" | "followers">(isPublic ? "public" : "followers");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [files, setFiles] = useState<File[]>([]);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [error, setError] = useState("");
  const [draftNotice, setDraftNotice] = useState("");
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [pending, setPending] = useState(false);
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  const draftStorageKey = `thebook-post-draft:${userId}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);
  useEffect(() => () => {
    for (const timer of optimisticMediaTimersRef.current) window.clearTimeout(timer);
    optimisticMediaTimersRef.current.clear();
    for (const urls of optimisticMediaUrlsRef.current.values()) {
      urls.forEach((url) => URL.revokeObjectURL(url));
    }
    optimisticMediaUrlsRef.current.clear();
  }, []);

  function openComposer() {
    setError("");
    setDraftNotice("");
    setHasLocalDraft(false);
    try {
      const saved = window.localStorage.getItem(draftStorageKey);
      setHasLocalDraft(Boolean(saved));
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        const draft = readPostDraft(parsed);
        if (!draft) {
          setError("The saved draft could not be read. You can start a new note or clear this device’s saved draft.");
        } else {
          setPostType(draft.postType);
          setContent(draft.content);
          setLinkUrl(draft.linkUrl);
          setAudience(draft.audience === "public" && !isPublic ? "followers" : draft.audience);
          setPollOptions(draft.pollOptions);
          setDraftNotice("Draft restored from this device. Images need to be selected again.");
        }
      }
    } catch (draftError) {
      setError(draftError instanceof Error ? `Could not open the saved draft: ${draftError.message}` : "Could not open the saved draft.");
    }
    setIsPreviewing(false);
    setIsOpen(true);
  }

  function saveDraft() {
    setError("");
    try {
      const draft: PostDraft = { postType, content, linkUrl, audience, pollOptions };
      window.localStorage.setItem(draftStorageKey, JSON.stringify(draft));
      setHasLocalDraft(true);
      setDraftNotice("Draft saved on this device. Attached images are not included.");
    } catch (draftError) {
      setError(draftError instanceof Error ? `Could not save this draft: ${draftError.message}` : "Could not save this draft.");
    }
  }

  function clearDraft() {
    setError("");
    try {
      window.localStorage.removeItem(draftStorageKey);
      setHasLocalDraft(false);
      setContent("");
      setLinkUrl("");
      setPollOptions(["", ""]);
      setFiles([]);
      setPostType("text");
      setAudience(isPublic ? "public" : "followers");
      setIsPreviewing(false);
      setDraftNotice("Saved draft cleared from this device.");
    } catch (draftError) {
      setError(draftError instanceof Error ? `Could not clear this draft: ${draftError.message}` : "Could not clear this draft.");
    }
  }

  function chooseFiles(selectedFiles: FileList | null) {
    if (!selectedFiles) return;
    const nextFiles = [...files];
    for (const file of Array.from(selectedFiles)) {
      if (!imageExtensions[file.type]) {
        setError(`${file.name} is not a supported image. Use JPEG, PNG, WebP, GIF or AVIF.`);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError(`${file.name} is larger than the 5 MB limit.`);
        continue;
      }
      if (nextFiles.length === 5) {
        setError("A post can include up to five images.");
        break;
      }
      nextFiles.push(file);
    }
    setFiles(nextFiles);
  }

  async function removeUploaded(paths: string[]) {
    if (paths.length === 0) return "";
    const { error: cleanupError } = await createClient()
      .storage.from("thebook-post-media").remove(paths);
    return cleanupError ? ` Image cleanup also failed: ${cleanupError.message}` : "";
  }

  async function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionActiveRef.current) return;
    submissionActiveRef.current = true;
    setError("");
    setPending(true);
    const uploadedPaths: string[] = [];
    const temporaryId = crypto.randomUUID();
    const mediaUrls = files.map((file) => URL.createObjectURL(file));
    optimisticMediaUrlsRef.current.set(temporaryId, mediaUrls);
    const clearOptimisticMedia = () => {
      const urls = optimisticMediaUrlsRef.current.get(temporaryId) ?? [];
      urls.forEach((url) => URL.revokeObjectURL(url));
      optimisticMediaUrlsRef.current.delete(temporaryId);
    };
    const rejectOptimisticPost = () => {
      window.dispatchEvent(new CustomEvent("campusly:post-failed", { detail: { temporaryId } }));
      clearOptimisticMedia();
    };
    window.dispatchEvent(new CustomEvent("campusly:post-pending", {
      detail: {
        temporaryId,
        authorId: userId,
        content: content.trim(),
        postType,
        mediaUrls,
        linkUrl: postType === "link" ? linkUrl.trim() : "",
        pollOptions: postType === "poll" ? pollOptions.map((option) => option.trim()).filter(Boolean) : [],
        audience,
        status: "publishing",
      },
    }));

    try {
      const supabase = createClient();
      for (const file of files) {
        const extension = imageExtensions[file.type];
        const path = `${userId}/posts/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("thebook-post-media")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) {
          setError(`Could not upload ${file.name}: ${uploadError.message}${await removeUploaded(uploadedPaths)}`);
          rejectOptimisticPost();
          setPending(false);
          return;
        }
        uploadedPaths.push(path);
      }

      const result: SocialActionResult = await createPost({
        postType,
        content,
        audience,
        linkUrl: postType === "link" ? linkUrl.trim() || undefined : undefined,
        mediaPaths: uploadedPaths,
        pollOptions: postType === "poll" ? pollOptions.map((option) => option.trim()) : [],
      });
      if (result.error) {
        setError(`${result.error}${await removeUploaded(uploadedPaths)}`);
        rejectOptimisticPost();
        setPending(false);
        return;
      }

      window.dispatchEvent(new CustomEvent("campusly:post-confirmed", {
        detail: { temporaryId, persistedId: result.value ?? undefined },
      }));
      const timer = window.setTimeout(() => {
        optimisticMediaTimersRef.current.delete(timer);
        clearOptimisticMedia();
      }, 30_000);
      optimisticMediaTimersRef.current.add(timer);
      setContent("");
      setLinkUrl("");
      setFiles([]);
      setPollOptions(["", ""]);
      setPostType("text");
      setIsPreviewing(false);
      try {
        window.localStorage.removeItem(draftStorageKey);
        setHasLocalDraft(false);
        setDraftNotice("");
      } catch (draftError) {
        setHasLocalDraft(true);
        setDraftNotice(draftError instanceof Error
          ? `Published, but this device could not clear the saved draft: ${draftError.message}`
          : "Published, but this device could not clear the saved draft.");
      }
      setIsOpen(false);
      router.refresh();
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : "Something went wrong while publishing.";
      setError(`${message}${await removeUploaded(uploadedPaths)}`);
      rejectOptimisticPost();
    } finally {
      submissionActiveRef.current = false;
      setPending(false);
    }
  }

  return (
    <div className="composer-control">
      <button className="create-post-desktop" type="button" onClick={openComposer}>
        <Plus size={16} /> Write a post
      </button>
      <button className="create-post-mobile" type="button" aria-label="Create a post" onClick={openComposer}>
        <Plus size={22} />
      </button>
      <dialog
        className="composer-dialog"
        ref={dialogRef}
        onCancel={() => setIsOpen(false)}
        onClose={() => setIsOpen(false)}
        aria-labelledby="composer-title"
      >
        <div className="composer-dialog-header">
          <div>
            <p className="eyebrow"><span className="eyebrow-mark" /> YOUR WORDS, YOUR CAMPUS</p>
            <h2 id="composer-title">Make a note of it.</h2>
            {draftNotice && <p className="composer-draft-notice" role="status">{draftNotice}</p>}
          </div>
          <button className="icon-button" type="button" aria-label="Close composer" onClick={() => setIsOpen(false)}>
            <X size={19} />
          </button>
        </div>
        <form className="post-composer-form" onSubmit={submitPost}>
          <div className="composer-view-tabs" role="group" aria-label="Composer view">
            <button type="button" className={!isPreviewing ? "is-selected" : ""} onClick={() => setIsPreviewing(false)}>Write</button>
            <button type="button" className={isPreviewing ? "is-selected" : ""} onClick={() => setIsPreviewing(true)}>Preview</button>
          </div>
          {!isPreviewing ? (
            <>
              <label>
                What are you sharing?
                <select value={postType} onChange={(event) => setPostType(event.target.value as ComposerPostType)}>
                  {postTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>
                Your post
                <textarea
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  maxLength={3000}
                  rows={5}
                  placeholder="A thought, a question, something you’re making…"
                  aria-describedby="composer-help"
                />
                <small id="composer-help">Use @username to mention a student and #topic to help others find this.</small>
              </label>
              {postType === "link" && (
                <label>
                  Link
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(event) => setLinkUrl(event.target.value)}
                    placeholder="https://"
                    required
                  />
                </label>
              )}
              {postType === "poll" && (
                <fieldset className="poll-choice-fields">
                  <legend>Poll choices</legend>
                  {pollOptions.map((option, index) => (
                    <input
                      key={index}
                      aria-label={`Poll choice ${index + 1}`}
                      value={option}
                      maxLength={100}
                      onChange={(event) => setPollOptions((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))}
                      placeholder={`Choice ${index + 1}`}
                    />
                  ))}
                  {pollOptions.length < 6 && (
                    <button className="text-button" type="button" onClick={() => setPollOptions((current) => [...current, ""])}>
                      <Plus size={14} /> Add a choice
                    </button>
                  )}
                  {pollOptions.length > 2 && (
                    <button className="text-button" type="button" onClick={() => setPollOptions((current) => current.slice(0, -1))}>
                      Remove last choice
                    </button>
                  )}
                </fieldset>
              )}
              <div className="composer-media">
                <div className="composer-media-heading">
                  <span>Images <small>Up to 5 · 5 MB each</small></span>
                  <button className="text-button" type="button" onClick={() => fileInputRef.current?.click()}>
                    <ImagePlus size={15} /> Add images
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  className="visually-hidden"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  multiple
                  onChange={(event) => chooseFiles(event.currentTarget.files)}
                />
                {files.length > 0 && (
                  <div className="composer-preview-list">
                    {files.map((file, index) => (
                      <div className="composer-preview" key={`${file.name}-${index}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previews[index]} alt={`Preview ${index + 1}: ${file.name}`} />
                        <button
                          type="button"
                          aria-label={`Remove ${file.name}`}
                          onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <label>
                Who can see this?
                <select value={audience} onChange={(event) => setAudience(event.target.value as "public" | "followers")}>
                  {!isPublic && <option value="followers">Followers only</option>}
                  {isPublic && <option value="public">All students</option>}
                  {isPublic && <option value="followers">Followers only</option>}
                </select>
              </label>
            </>
          ) : (
            <article className="composer-live-preview">
              <p className="eyebrow">{postTypes.find(([value]) => value === postType)?.[1]} · {audience === "public" ? "ALL STUDENTS" : "FOLLOWERS"}</p>
              <p>{content || "Your post text will appear here."}</p>
              {postType === "link" && linkUrl && <span className="composer-preview-link">{linkUrl}</span>}
              {postType === "poll" && (
                <ul>{pollOptions.filter(Boolean).map((option) => <li key={option}>{option}</li>)}</ul>
              )}
              {files.length > 0 && (
                <div className="composer-preview-list">
                  {files.map((file, index) => (
                    <div className="composer-preview" key={`${file.name}-${index}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={previews[index]} alt={`Preview ${index + 1}: ${file.name}`} />
                    </div>
                  ))}
                </div>
              )}
            </article>
          )}
          {error && <p className="form-message form-error" role="alert">{error}</p>}
          <div className="composer-submit-row">
            <small>Drafts stay on this device. Images are not saved with drafts.</small>
            <div className="composer-submit-actions">
              {hasLocalDraft && <button className="text-button" type="button" onClick={clearDraft}>Clear draft</button>}
              <button className="button button-outline" type="button" onClick={saveDraft}>Save draft</button>
              <button className="button button-signal" type="submit" disabled={pending}>
                {pending ? "Publishing…" : "Publish note"}
              </button>
            </div>
          </div>
        </form>
      </dialog>
    </div>
  );
}

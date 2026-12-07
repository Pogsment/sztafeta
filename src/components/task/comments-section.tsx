"use client";

import { useState } from "react";
import { api, errorMessage, paths } from "@/client/api-client";
import { useFormErrors } from "@/client/use-form-errors";
import { canDeleteComment } from "@/domain/permissions";
import { useProject } from "@/components/project/project-store";
import { useLiveResource } from "@/components/project/use-live-resource";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { FormError, TextAreaField } from "@/components/ui/field";
import { LoadingBlock } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import type { CommentDto, TaskDto } from "@/shared/dto";
import { formatDateTime } from "@/shared/labels";
import { createCommentSchema } from "@/shared/schemas";

export function CommentsSection({ task }: { task: TaskDto }) {
  const { project, currentUser, mutate } = useProject();
  const toast = useToast();
  const confirm = useConfirm();
  const form = useFormErrors();
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const { data, error, reload } = useLiveResource<{ comments: CommentDto[] }>(
    paths.comments(project.id, task.id),
    (signal) => signal.topic === "resync" || (signal.topic === "comments" && signal.entityId === task.id),
  );

  const submit = async () => {
    const input = form.validate(createCommentSchema, { body });
    if (!input) return;
    setPending(true);
    try {
      await mutate(() => api.post(paths.comments(project.id, task.id), input));
      setBody("");
      await reload();
    } catch (err) {
      form.handleApiError(err);
    } finally {
      setPending(false);
    }
  };

  return (
    <section aria-labelledby={`comments-${task.id}`} className="border-t border-line pt-5">
      <h3 id={`comments-${task.id}`} className="text-sm font-semibold">
        Komentarze {data ? <span className="font-normal text-ink-subtle">({data.comments.length})</span> : null}
      </h3>

      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      {!data && !error ? <LoadingBlock label="Wczytywanie komentarzy…" /> : null}
      {data && data.comments.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">Nikt jeszcze nie skomentował. Napisz pierwszy komentarz – pytanie, pomysł albo postęp.</p>
      ) : null}

      {data && data.comments.length > 0 ? (
        <ol className="mt-3 flex flex-col gap-4">
          {data.comments.map((comment) => (
            <li key={comment.id} className="flex gap-3">
              <Avatar name={comment.authorName} size={28} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-medium">{comment.authorName ?? "Usunięte konto"}</span>
                  <time dateTime={comment.createdAt} className="text-[12px] text-ink-subtle">
                    {formatDateTime(comment.createdAt)}
                  </time>
                  {canDeleteComment({ userId: currentUser.id, role: project.role }, comment.authorId) ? (
                    <button
                      type="button"
                      className="ml-auto rounded text-[12px] text-ink-subtle hover:text-danger"
                      onClick={async () => {
                        const ok = await confirm({
                          title: "Usunąć komentarz?",
                          message: "Komentarz zniknie dla całego zespołu.",
                          confirmLabel: "Usuń komentarz",
                        });
                        if (!ok) return;
                        try {
                          await mutate(() => api.delete(paths.comment(project.id, task.id, comment.id)));
                          await reload();
                        } catch (err) {
                          toast.show(errorMessage(err), "error");
                        }
                      }}
                    >
                      Usuń
                    </button>
                  ) : null}
                </div>
                <p className="mt-0.5 text-sm whitespace-pre-wrap text-ink">{comment.body}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      <form
        noValidate
        className="mt-4 flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextAreaField
          label="Nowy komentarz"
          value={body}
          rows={3}
          className="min-h-20"
          error={form.fieldErrors.body}
          hint="Ctrl + Enter wysyła komentarz."
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <FormError message={form.formError} />
        <Button type="submit" size="sm" loading={pending} className="self-start">
          Dodaj komentarz
        </Button>
      </form>
    </section>
  );
}

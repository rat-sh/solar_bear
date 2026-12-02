"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ky, { HTTPError } from "ky";
import {
  BotIcon,
  CheckIcon,
  Code2Icon,
  CopyIcon,
  HistoryIcon,
  LoaderIcon,
  PlusIcon,
  SendIcon,
  SparklesIcon,
  SquareIcon,
  XIcon,
} from "lucide-react";
import Markdown from "react-markdown";
import { toast } from "sonner";

import type { PromptRefinerSpec } from "@/app/api/refine-prompt/route";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAiSettingsStore } from "@/features/ai/store/use-ai-settings-store";
import { useFiles } from "@/features/projects/hooks/use-files";
import { cn } from "@/lib/utils";

import { Id } from "../../../../convex/_generated/dataModel";
import { DEFAULT_CONVERSATION_TITLE } from "../constants";
import {
  useConversation,
  useConversations,
  useCreateConversation,
  useMessages,
} from "../hooks/use-conversations";
import { ModelSelector } from "./model-selector";
import { PastConversationsDialog } from "./past-conversations-dialog";
import { PromptRefinerCard } from "./prompt-refiner-card";

interface PendingRefinement {
  originalPrompt: string;
  spec: PromptRefinerSpec;
}

export const ConversationSidebar = ({
  projectId,
}: {
  projectId: Id<"projects">;
}) => {
  const [input, setInput] = useState("");
  const [selectedConversationId, setSelectedConversationId] =
    useState<Id<"conversations"> | null>(null);
  const [pastConversationsOpen, setPastConversationsOpen] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingRefinement, setPendingRefinement] =
    useState<PendingRefinement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  const modelId = useAiSettingsStore((s) => s.modelId);
  const refinePromptEnabled = useAiSettingsStore((s) => s.refinePromptEnabled);
  const setRefinePromptEnabled = useAiSettingsStore(
    (s) => s.setRefinePromptEnabled,
  );
  const attachedSnippet = useAiSettingsStore((s) => s.attachedSnippet);
  const attachSnippet = useAiSettingsStore((s) => s.attachSnippet);

  const createConversation = useCreateConversation();
  const conversations = useConversations(projectId);
  const projectFiles = useFiles(projectId);

  const activeConversationId =
    selectedConversationId ?? conversations?.[0]?._id ?? null;

  const activeConversation = useConversation(activeConversationId);
  const conversationMessages = useMessages(activeConversationId);

  const isProcessing = Boolean(
    conversationMessages?.some((msg) => msg.status === "processing"),
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversationMessages?.length, pendingRefinement]);

  useEffect(() => {
    const handlePreset = (event: Event) => {
      const detail = (event as CustomEvent<{ prompt?: string }>).detail;
      if (detail?.prompt) {
        setInput(detail.prompt);
      }
    };

    window.addEventListener("solar-bear:chat-preset", handlePreset);
    return () => {
      window.removeEventListener("solar-bear:chat-preset", handlePreset);
    };
  }, []);

  const handleCreateConversation = useCallback(async () => {
    try {
      const newId = await createConversation({
        projectId,
        title: DEFAULT_CONVERSATION_TITLE,
      });
      setSelectedConversationId(newId);
      setPendingRefinement(null);
      return newId;
    } catch {
      toast.error("Unable to create new conversation");
      return null;
    }
  }, [createConversation, projectId]);

  const dispatchMessage = useCallback(
    async (promptText: string) => {
      const trimmed = promptText.trim();
      if (!trimmed) return;

      setIsSubmitting(true);
      try {
        let conversationId = activeConversationId;
        if (!conversationId) {
          conversationId = await handleCreateConversation();
          if (!conversationId) return;
        }

        const fullMessage = attachedSnippet
          ? `${trimmed}\n\n\`\`\`${attachedSnippet.fileName}\n${attachedSnippet.code}\n\`\`\``
          : trimmed;

        await ky.post("/api/messages", {
          json: {
            conversationId,
            message: fullMessage,
            modelId,
          },
        });

        setInput("");
        setPendingRefinement(null);
        attachSnippet(null);
      } catch (err) {
        if (err instanceof HTTPError) {
          try {
            const body = (await err.response.json()) as { error?: string };
            toast.error(body.error ?? "Failed to send message");
            return;
          } catch {
            // Fall through
          }
        }
        toast.error("Failed to send message");
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      activeConversationId,
      attachSnippet,
      attachedSnippet,
      handleCreateConversation,
      modelId,
    ],
  );

  const handleCancel = async () => {
    try {
      await ky.post("/api/messages/cancel", {
        json: { projectId },
      });
    } catch {
      toast.error("Unable to cancel request");
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();

    if (isProcessing) {
      await handleCancel();
      return;
    }

    const trimmed = input.trim();
    if (!trimmed || isRefining || isSubmitting) return;

    if (!refinePromptEnabled) {
      await dispatchMessage(trimmed);
      return;
    }

    setIsRefining(true);
    try {
      const spec = await ky
        .post("/api/refine-prompt", {
          json: {
            prompt: trimmed,
            projectFiles: projectFiles?.map((f) => f.name) ?? [],
            attachedSnippet,
            modelId,
          },
        })
        .json<PromptRefinerSpec>();

      setPendingRefinement({ originalPrompt: trimmed, spec });
    } catch {
      toast.error("Prompt refiner unavailable — sending original prompt");
      await dispatchMessage(trimmed);
    } finally {
      setIsRefining(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <>
      <PastConversationsDialog
        projectId={projectId}
        open={pastConversationsOpen}
        onOpenChange={setPastConversationsOpen}
        onSelect={(id) => {
          setSelectedConversationId(id);
          setPendingRefinement(null);
        }}
      />

      <div className="flex flex-col h-full bg-sidebar">
        <div className="h-8.5 px-2.5 flex items-center justify-between border-b bg-accent/40 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <BotIcon className="size-3.5 text-amber-400 shrink-0" />
            <span className="text-xs font-medium truncate">
              {activeConversation?.title ?? DEFAULT_CONVERSATION_TITLE}
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <Button
              type="button"
              size="icon-xs"
              variant="highlight"
              aria-label="Conversation history"
              onClick={() => setPastConversationsOpen(true)}
            >
              <HistoryIcon className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="highlight"
              aria-label="New conversation"
              onClick={handleCreateConversation}
            >
              <PlusIcon className="size-3.5" />
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-3 flex flex-col gap-3">
            {(!conversationMessages || conversationMessages.length === 0) && (
              <div className="py-10 px-4 text-center flex flex-col items-center gap-2">
                <SparklesIcon className="size-6 text-amber-400/80" />
                <p className="text-sm font-medium text-foreground">
                  Solar Bear Coding Agent
                </p>
                <p className="text-xs text-muted-foreground max-w-xs">
                  Describe what you want to build or refactor. With Prompt
                  Refiner enabled, Solar Bear clarifies ambiguity before
                  writing code.
                </p>
              </div>
            )}

            {conversationMessages?.map((message, index) => {
              const isLast = index === conversationMessages.length - 1;
              const isUser = message.role === "user";

              return (
                <div
                  key={message._id}
                  className={cn(
                    "flex flex-col gap-1 text-xs",
                    isUser ? "items-end" : "items-start",
                  )}
                >
                  <div
                    className={cn(
                      "rounded-lg px-3 py-2 max-w-[92%] wrap-break-word",
                      isUser
                        ? "bg-primary text-primary-foreground"
                        : "bg-background border border-border text-foreground",
                    )}
                  >
                    {message.status === "processing" ? (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <LoaderIcon className="size-3.5 animate-spin" />
                        <span>Working on your workspace...</span>
                      </div>
                    ) : message.status === "cancelled" ? (
                      <span className="text-muted-foreground italic">
                        Request cancelled
                      </span>
                    ) : isUser ? (
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    ) : (
                      <div className="prose prose-invert prose-xs max-w-none [&_pre]:bg-sidebar [&_pre]:p-2 [&_pre]:rounded [&_pre]:overflow-x-auto [&_code]:font-mono">
                        <Markdown>{message.content}</Markdown>
                      </div>
                    )}
                  </div>

                  {!isUser && message.status === "completed" && isLast && (
                    <button
                      type="button"
                      onClick={() => handleCopy(message._id, message.content)}
                      className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground px-1"
                    >
                      {copiedId === message._id ? (
                        <>
                          <CheckIcon className="size-3" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <CopyIcon className="size-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        {pendingRefinement && (
          <PromptRefinerCard
            originalPrompt={pendingRefinement.originalPrompt}
            spec={pendingRefinement.spec}
            onConfirm={(finalPrompt) => void dispatchMessage(finalPrompt)}
            onRunOriginal={() =>
              void dispatchMessage(pendingRefinement.originalPrompt)
            }
            onCancel={() => setPendingRefinement(null)}
          />
        )}

        <form
          onSubmit={handleSubmit}
          className="p-3 pt-2 border-t bg-sidebar flex flex-col gap-2 shrink-0"
        >
          {attachedSnippet && (
            <div className="flex items-center justify-between gap-2 px-2 py-1 rounded border bg-background text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Code2Icon className="size-3 text-amber-400 shrink-0" />
                <span className="font-mono truncate">
                  {attachedSnippet.fileName}
                  {attachedSnippet.startLine
                    ? `:${attachedSnippet.startLine}-${attachedSnippet.endLine ?? attachedSnippet.startLine}`
                    : ""}
                </span>
              </div>
              <button
                type="button"
                aria-label="Remove attached snippet"
                onClick={() => attachSnippet(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                <XIcon className="size-3" />
              </button>
            </div>
          )}

          <Textarea
            placeholder="Ask Solar Bear to build, fix, or explain..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isProcessing || isRefining || isSubmitting}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            className="min-h-18 max-h-40 resize-none text-xs bg-background"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ModelSelector />
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
                <Switch
                  size="sm"
                  checked={refinePromptEnabled}
                  onCheckedChange={setRefinePromptEnabled}
                />
                <span>Refine</span>
              </label>
            </div>

            {isProcessing ? (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={handleCancel}
                className="h-7 px-2.5 gap-1 text-xs"
              >
                <SquareIcon className="size-3" />
                <span>Stop</span>
              </Button>
            ) : (
              <Button
                type="submit"
                size="sm"
                disabled={!input.trim() || isRefining || isSubmitting}
                className="h-7 px-2.5 gap-1 text-xs"
              >
                {isRefining ? (
                  <>
                    <LoaderIcon className="size-3 animate-spin" />
                    <span>Refining...</span>
                  </>
                ) : (
                  <>
                    <SendIcon className="size-3" />
                    <span>Send</span>
                  </>
                )}
              </Button>
            )}
          </div>
        </form>
      </div>
    </>
  );
};

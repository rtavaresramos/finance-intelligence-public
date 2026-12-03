import { SkeletonRows } from './loading-skeleton';
import { useEffect, useState } from 'react';

import { Modal, ModalBody, ModalContent, ModalDescription, ModalHeader, ModalTitle, ModalTrigger } from './vendor/components/ui/modal';
import { Button } from './vendor/components/ui/button';

type Exchange = {
  model: string;
  messages: { role: string; content: string }[];
  response: { content?: string; refusal?: string; tool_calls?: unknown[]; usage?: { prompt_tokens?: number; completion_tokens?: number } } | null;
};

export function AuditExchange({ eventId }: { eventId: number }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Exchange>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setFailed(false);
    fetch(`/api/logs/${eventId}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<Exchange>;
      })
      .then((exchange) => { if (!controller.signal.aborted) setData(exchange); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [eventId, open]);

  const response = data?.response;
  return (
    <Modal open={open} onOpenChange={setOpen}>
      <ModalTrigger asChild>
         <Button variant="outline" size="sm" aria-label={`View prompts for event ${eventId}`}>View prompts</Button>
      </ModalTrigger>
      <ModalContent className="audit-exchange">
        <ModalHeader>
          <ModalTitle>AI interaction</ModalTitle>
          <ModalDescription>Event #{eventId}{data && ` · Model ${data.model}`}</ModalDescription>
        </ModalHeader>
        <ModalBody className="pr-1">
          {failed ? <p role="alert">Could not load the interaction.</p> : !data ? (
            <SkeletonRows count={2} />
          ) : (
            <div className="exchange-sections">
              {response?.usage && <section><h3>Tokens reported by provider</h3>
                <p>Input: {response.usage.prompt_tokens ?? '—'} · Output: {response.usage.completion_tokens ?? '—'}</p>
              </section>}
              <section><h3>Your prompt</h3><pre>{data.messages.at(-1)?.content}</pre></section>
              <section><h3>System prompt sent</h3><pre>{data.messages[0]?.content}</pre></section>
              {data.messages.length > 2 && <details><summary>Conversation history sent</summary>
                {data.messages.slice(1, -1).map((message, index) =>
                  <pre key={index}>{message.role === 'user' ? 'You' : 'Assistant'}: {message.content}</pre>)}
              </details>}
              <section><h3>Provider response</h3>
                {response?.content && <pre>{response.content}</pre>}
                {response?.refusal && <pre>{response.refusal}</pre>}
                {response?.tool_calls?.length ? <><h4>Chamadas de ferramenta</h4>
                  <pre>{JSON.stringify(response.tool_calls, null, 2)}</pre></> : null}
                {!response?.content && !response?.refusal && !response?.tool_calls?.length &&
                  <p>No message response recorded.</p>}
              </section>
            </div>
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

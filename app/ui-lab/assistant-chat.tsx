import { Content } from '@radix-ui/react-dialog';
import { ChevronDown, MessageCircle, Send } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';

import { Button } from './vendor/components/ui/button';
import { Modal, ModalClose, ModalDescription, ModalPortal, ModalTitle, ModalTrigger } from './vendor/components/ui/modal';
import { IconButton } from './vendor/components/ui/icon-button';
import { Input } from './vendor/components/ui/input';

type Turn = { role: 'user' | 'assistant'; content: string; decision?: string[] };
type Proposal = { id: string; action: keyof typeof labels; review: Record<string, string> };
type Result = { message?: string; proposals?: Proposal[]; record_id?: number; error?: string };

const labels = {
  card_create: ['Revisar cadastro de cartão', 'Cartão cadastrado'],
  card_charge: ['Revisar compra no cartão', 'Compra no cartão registrada'],
  card_recurring: ['Revisar assinatura no cartão', 'Assinatura no cartão cadastrada'],
  credit_plan: ['Revisar cadastro de crédito', 'Crédito cadastrado'],
  account: ['Revisar nova conta', 'Conta cadastrada'],
  movement: ['Revisar lançamento', 'Lançamento salvo'],
  recurring_expense: ['Revisar despesa recorrente', 'Despesa recorrente agendada'],
  recurring_income: ['Revisar receita recorrente', 'Recorrência cadastrada'],
  recurring_income_update: ['Revisar ajuste de recorrência', 'Recorrência atualizada'],
  recurring_income_receipt: ['Revisar recebimento', 'Recebimento registrado'],
};
const suggestions = [
  ['Cadastrar crédito ou compra parcelada', 'Quero cadastrar um crédito ou uma compra parcelada.'],
  ['Agendar despesa recorrente', 'Quero cadastrar uma despesa recorrente.'],
  ['Registrar uma despesa', 'Quero registrar uma despesa.'],
  ['Registrar uma receita', 'Quero registrar uma receita.'],
  ['Registrar uma transferência', 'Quero registrar uma transferência entre minhas contas.'],
  ['Cadastrar receita recorrente', 'Quero cadastrar uma receita recorrente.'],
  ['Cadastrar uma conta', 'Quero cadastrar uma conta.'],
];

async function post(path: string, body: object): Promise<Result> {
  const response = await fetch('/api/assistant/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result: Result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Não foi possível concluir a ação.');
  return result;
}

export function AssistantChat({ onActivity, trigger, preview }: {
  onActivity: (saved: boolean) => void;
  trigger: ReactNode;
  preview: boolean;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const messageField = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const message = input.trim();
    if (!message || busy || proposals.length) return;
    setBusy(true);
    setError('');
    try {
      const lastRequest = turns.findLastIndex((turn) => turn.role === 'user');
      const recent = lastRequest >= 0 && turns.length - lastRequest > 4
        ? [turns[lastRequest], ...turns.slice(-3)] : turns.slice(-4);
      const result = await post('chat', { message, history: recent.map(({ role, content, decision }) => ({
        role, content: decision ? JSON.stringify(decision) : content,
      })) });
      setTurns([...turns, { role: 'user', content: message }, ...(
        result.message ? [{ role: 'assistant' as const, content: result.message }] : []
      )]);
      setProposals(result.proposals ?? []);
      onActivity(false);
      setInput('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível acessar o assistente.');
    } finally {
      setBusy(false);
    }
  }

  async function decide(decision: 'confirm' | 'cancel', items: Proposal[]) {
    if (busy || !items.length) return;
    setBusy(true);
    setError('');
    const failures: string[] = [];
    let changed = false;
    try {
      for (const proposal of items) {
        const item = proposal.review.Nome || proposal.review.Descrição || proposal.review.Receita;
        const date = proposal.review.Data || proposal.review['Próximo recebimento'] || proposal.review.Ciclo || proposal.review['Primeiro vencimento'];
        const subject = date ? `${item} · ${date}` : item;
        try {
          const result = await post(decision, { id: proposal.id });
          changed = true;
          setProposals((pending) => pending.filter(({ id }) => id !== proposal.id));
          const summary = decision === 'cancel'
            ? `Ação cancelada: ${subject}.`
            : `${labels[proposal.action][1]}: ${subject} · registro #${result.record_id}.`;
          const details = Object.entries(proposal.review).map(([label, value]) => `${label}=${value}`);
          setTurns((previous) => [...previous, {
            role: 'assistant', content: summary,
            decision: [decision === 'cancel' ? 'cancelado' : 'confirmado', proposal.action, ...details],
          }]);
        } catch (failure) {
          failures.push(`${subject}: ${failure instanceof Error ? failure.message : 'Não foi possível concluir a ação.'}`);
        }
      }
      setError(failures.join(' '));
      onActivity(changed && decision === 'confirm');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal modal={false}>
      <ModalTrigger asChild>{trigger}</ModalTrigger>
      <ModalPortal>
        <Content className="finance-editor assistant-panel">
          <header className="assistant-header">
            <div className="assistant-heading">
              <span className="assistant-dot" aria-hidden="true" />
              <MessageCircle className="assistant-symbol" aria-hidden="true" />
              <ModalTitle>Finance Assistant</ModalTitle>
            </div>
            <ModalClose asChild>
              <IconButton variant="ghost" size="sm" aria-label="Minimize the finance assistant" title="Recolher">
                <ChevronDown aria-hidden="true" />
              </IconButton>
            </ModalClose>
          </header>
          {preview ? <ModalDescription className="assistant-body">Volte aos seus dados para usar o assistente.</ModalDescription> : (
            <>
              <div className="assistant-body">
                {!turns.length && !proposals.length && (
                  <>
                    <p>Sugestões para começar:</p>
                    <div className="assistant-suggestions">
                      {suggestions.map(([label, message]) => (
                        <Button key={label} variant="outline" size="sm" disabled={busy}
                          onClick={() => { setInput(message); messageField.current?.focus(); }}>{label}</Button>
                      ))}
                    </div>
                  </>
                )}
                <div className="assistant-turns" role="log" aria-label="Conversa">
                  {turns.map((turn, index) => <p className={`assistant-turn ${turn.role}`} key={index}>{turn.content}</p>)}
                </div>
                {proposals.length > 1 && (
                  <div className="form-actions">
                    <Button variant="default" disabled={busy} onClick={() => void decide('confirm', proposals)}>
                      Confirmar todos ({proposals.length})
                    </Button>
                  </div>
                )}
                {proposals.map((proposal) => (
                  <section key={proposal.id} className="assistant-proposal" aria-label="Proposta de cadastro">
                    <h3>{labels[proposal.action][0]}</h3>
                    <dl>{Object.entries(proposal.review).map(([label, value]) =>
                      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
                    <div className="form-actions">
                      <Button variant="outline" disabled={busy} onClick={() => void decide('cancel', [proposal])}>Cancelar</Button>
                      <Button variant="default" disabled={busy} onClick={() => void decide('confirm', [proposal])}>Confirmar</Button>
                    </div>
                  </section>
                ))}
                {error && <p className="editor-error" role="alert">{error}</p>}
              </div>
              <footer className="assistant-footer">
                <form className="assistant-compose" onSubmit={submit}>
                  <Input ref={messageField} aria-label="Mensagem" placeholder="O que você quer registrar?" maxLength={3000}
                    value={input} onChange={(event) => setInput(event.target.value)} disabled={busy || proposals.length > 0} />
                  <IconButton type="submit" variant="outline" aria-label="Enviar" title="Enviar"
                    disabled={busy || !input.trim() || proposals.length > 0} optimisticStatus={busy ? 'pending' : 'idle'}>
                    {!busy && <Send aria-hidden="true" />}
                  </IconButton>
                </form>
                <ModalDescription>O texto e os apelidos das contas são enviados ao provedor de IA configurado.</ModalDescription>
              </footer>
            </>
          )}
        </Content>
      </ModalPortal>
    </Modal>
  );
}

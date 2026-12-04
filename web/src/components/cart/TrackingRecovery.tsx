import { useEffect, useState, type SubmitEvent } from 'react';
import { checkoutRequest, CheckoutError, trackingPath } from '../../data/checkout-client';

export default function TrackingRecovery() {
  const [token, setToken] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    function readLink() {
      const candidate = window.location.hash.slice(1);
      setToken(/^[a-f0-9]{64}$/.test(candidate) ? candidate : '');
      setReady(true);
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (token) {
        const result = await checkoutRequest<{ token: string }>('tracking-recovery', { action: 'redeem', token });
        window.location.replace(trackingPath(result.token));
      } else {
        const fields = new FormData(event.currentTarget);
        await checkoutRequest('tracking-recovery', { action: 'request', reference: String(fields.get('reference')).trim().toUpperCase(),
          email: String(fields.get('email')).trim() });
        setMessage('Si los datos corresponden a un pedido, recibirás un enlace para recuperar el seguimiento.');
      }
    } catch (error) {
      setMessage(error instanceof CheckoutError && error.status === 429 ? 'Espera un momento antes de volver a intentarlo.'
        : token ? 'No pudimos confirmar el enlace. Solicita uno nuevo.' : 'La recuperación no está disponible por el momento.');
    } finally { setBusy(false); }
  }

  if (!ready) return <p role="status">Cargando recuperación…</p>;
  return <>
    <form className="shop-panel" onSubmit={submit}>
      {token ? <p>Confirma que deseas consultar el seguimiento del pedido asociado a este enlace.</p> : <div className="commerce-filter">
        <div><label htmlFor="recovery-reference">Referencia del pedido</label><input id="recovery-reference" name="reference" maxLength={19}
          required pattern="[Ee][Ss]-[A-Fa-f0-9]{16}" autoComplete="off" /></div>
        <div><label htmlFor="recovery-email">Correo del pedido</label><input id="recovery-email" name="email" required type="email"
          maxLength={254} autoComplete="email" /></div>
      </div>}
      <button className="button" disabled={busy}>{token ? 'Confirmar recuperación' : 'Solicitar enlace'}</button>
    </form>
    {message && <p role="status" className="notice">{message}</p>}
    {token && <a href="/pedido/recuperar/" onClick={event => {
      event.preventDefault();
      window.history.replaceState(null, '', '/pedido/recuperar/');
      setToken(''); setMessage('');
    }}>Solicitar otro enlace</a>}
  </>;
}

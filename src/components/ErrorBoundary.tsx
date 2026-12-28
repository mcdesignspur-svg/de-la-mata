import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode; resetKey?: string };
type State = { failed: boolean; resetKey?: string };

/** Shows a way out if a screen fails to render, instead of leaving the page blank. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) return { failed: false, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="container page-hero" style={{ maxWidth: 640 }}>
        <div className="eyebrow">De La Mata</div>
        <h1>Algo salió mal en esta pantalla.</h1>
        <p className="lede">Recarga la página para intentarlo otra vez. Tu carrito sigue guardado.</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
          <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} onClick={() => window.location.reload()}>
            Recargar
          </button>
          <a href="/mercado" className="btn btn-ghost" style={{ minHeight: 44 }}>Ir al mercado</a>
        </div>
      </main>
    );
  }
}

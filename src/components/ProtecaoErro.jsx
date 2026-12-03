import { Component } from 'react';

// Se alguma tela quebrar, mostra o erro e um botão para recarregar, em vez de deixar o app em branco.
export default class ProtecaoErro extends Component {
  state = { erro: null };

  static getDerivedStateFromError(erro) {
    return { erro };
  }

  componentDidCatch(erro, info) {
    console.error('Erro na tela:', erro, info?.componentStack);
  }

  render() {
    const { erro } = this.state;
    if (!erro) return this.props.children;

    return (
      <div className="fixed inset-0 z-[300] flex flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <img src="/logo-app.webp" alt="" className="h-20 w-20 rounded-2xl" />
        <h1 className="text-xl font-bold text-foreground">Ops, algo deu errado</h1>
        <p className="text-sm text-foreground-muted">O app encontrou um problema nesta tela. Toque abaixo para recarregar.</p>
        <pre className="max-h-32 w-full overflow-auto whitespace-pre-wrap rounded-xl bg-foreground/5 p-3 text-left text-[11px] text-foreground-muted">
          {String(erro?.message || erro)}
        </pre>
        <button
          type="button"
          onClick={() => window.location.replace('/')}
          className="cursor-pointer rounded-full bg-primary-dark px-6 py-3 text-sm font-bold text-white dark:text-slate-950"
        >
          Recarregar o app
        </button>
      </div>
    );
  }
}

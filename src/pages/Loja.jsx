import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IonContent, IonPage } from '@ionic/react';
import { FaStore, FaLock, FaCheck, FaCoins } from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import Avatar from '../components/Avatar';
import Aviso, { useAviso } from '../components/Aviso';
import { useAuth } from '../context/AuthContext';
import { useTelaAtiva } from '../lib/rotas';
import { nivelDe } from '../lib/gamificacao';
import { CATEGORIAS_LOJA, ITENS_LOJA, comprarItem, equiparItem, saldoLoja } from '../lib/loja';

// Prévia de cada item com o próprio perfil.
function Previa({ item, perfil }) {
  if (item.categoria === 'moldura') {
    return <Avatar nome={perfil.nome} anel={perfil.anel} fotoId={perfil.avatarId} tamanho="lg" moldura={item.id} />;
  }
  if (item.categoria === 'corNome') {
    return <span className={`font-display text-lg font-black ${item.classe}`}>{perfil.nome.split(' ')[0]}</span>;
  }
  return <span className={`block h-16 w-full rounded-xl ${item.classe}`} />;
}

// Loja de recompensas: gasta o XP acumulado em enfeites do perfil (o ranking não muda).
export default function Loja() {
  const navigate = useNavigate();
  const ativa = useTelaAtiva('/loja');
  const { usuario, perfil, setPerfil, carregando } = useAuth();
  const [categoria, setCategoria] = useState('moldura');
  const [ocupado, setOcupado] = useState('');
  const [aviso, mostrarAviso, fecharAviso] = useAviso();

  useEffect(() => {
    if (ativa && !carregando && !usuario) navigate('/login?voltar=/loja', { replace: true });
  }, [ativa, carregando, usuario, navigate]);

  if (!perfil) {
    return (
      <IonPage>
        <AppHeader titulo="Loja" voltar="/perfil" />
        <IonContent fullscreen>
          <div className="m-4 h-64 animate-pulse rounded-2xl bg-foreground/10" />
        </IonContent>
      </IonPage>
    );
  }

  const saldo = saldoLoja(perfil);
  const nivel = nivelDe(perfil.xp).numero;
  const meus = perfil.itens || [];
  const cat = CATEGORIAS_LOJA.find((c) => c.id === categoria);
  const equipado = perfil[cat.campo] || null;

  const executar = async (item, acao) => {
    try {
      setOcupado(item?.id || 'nenhum');
      const atualizado = acao === 'comprar' ? await comprarItem(item, nivel) : await equiparItem(categoria, item?.id || null);
      setPerfil(atualizado);
      mostrarAviso('sucesso', acao === 'comprar' ? `${item.nome} é seu! Já está equipado.` : item ? `${item.nome} equipado.` : 'Item removido do perfil.');
    } catch (erro) {
      mostrarAviso('erro', erro.message);
    } finally {
      setOcupado('');
    }
  };

  return (
    <IonPage>
      <AppHeader titulo="Loja" voltar="/perfil" />
      <IonContent fullscreen>
        <main id="conteudo" className="mx-auto max-w-3xl space-y-4 px-4 py-4">
          <section className="flex items-center gap-4 rounded-2xl bg-linear-to-br from-purple-600 to-indigo-700 p-5 text-white shadow-md">
            <FaStore aria-hidden="true" className="shrink-0 text-4xl opacity-90" />
            <div className="min-w-0 flex-1">
              <p className="text-sm opacity-85">Seu saldo para gastar</p>
              <p className="flex items-center gap-2 font-display text-3xl font-black">
                <FaCoins aria-hidden="true" className="text-amber-300" /> {saldo} XP
              </p>
              <p className="mt-0.5 text-xs opacity-80">Comprar não tira XP do ranking nem do seu nível.</p>
            </div>
          </section>

          <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Categorias da loja">
            {CATEGORIAS_LOJA.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={categoria === c.id}
                onClick={() => setCategoria(c.id)}
                className={`shrink-0 cursor-pointer rounded-full border px-4 py-2 text-sm font-bold transition ${
                  categoria === c.id ? 'border-transparent bg-primary-dark text-white dark:text-slate-950' : 'border-border bg-card text-foreground-muted'
                }`}
              >
                {c.rotulo}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-foreground-muted">{cat.descricao}</p>
            {equipado && (
              <button
                type="button"
                onClick={() => executar(null, 'equipar')}
                disabled={Boolean(ocupado)}
                className="shrink-0 cursor-pointer text-sm font-bold text-foreground-muted underline"
              >
                Tirar
              </button>
            )}
          </div>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {ITENS_LOJA.filter((i) => i.categoria === categoria).map((item) => {
              const tenho = meus.includes(item.id);
              const usando = equipado === item.id;
              const bloqueado = item.nivel && nivel < item.nivel;
              const caro = saldo < item.preco;
              return (
                <li
                  key={item.id}
                  className={`flex flex-col items-center gap-3 rounded-2xl border bg-card p-4 text-center shadow-sm ${usando ? 'border-primary ring-2 ring-primary/30' : 'border-border'}`}
                >
                  <div className="flex h-24 w-full items-center justify-center">
                    <Previa item={item} perfil={perfil} />
                  </div>
                  <p className="font-bold text-foreground">{item.nome}</p>
                  {usando ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1.5 text-xs font-bold text-primary-text">
                      <FaCheck aria-hidden="true" /> Em uso
                    </span>
                  ) : tenho ? (
                    <button
                      type="button"
                      onClick={() => executar(item, 'equipar')}
                      disabled={Boolean(ocupado)}
                      className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-xs font-bold text-foreground"
                    >
                      Usar
                    </button>
                  ) : bloqueado ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground/5 px-3 py-1.5 text-xs font-bold text-foreground-muted">
                      <FaLock aria-hidden="true" /> Nível {item.nivel}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => executar(item, 'comprar')}
                      disabled={Boolean(ocupado) || caro}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary-dark px-3 py-1.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-950"
                    >
                      <FaCoins aria-hidden="true" /> {item.preco} XP
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </main>
      </IonContent>
      <Aviso aviso={aviso} onFechar={fecharAviso} />
    </IonPage>
  );
}

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { FaLocationCrosshairs, FaMapLocationDot } from 'react-icons/fa6';
import { getRing } from '../lib/rings';
import { coordenadasDaMissao, distanciaKm } from '../lib/geocodificacao';

const CENTRO_BRASIL = [-14.2, -51.9];

// Alfinete redondo na cor do anel da missão. n > 0: missões no mesmo lugar ficam lado a lado.
function alfinete(missao, n = 0) {
  const ring = getRing(missao.ring);
  const cor = `var(${ring.bg.replace('bg-', '--')})`;
  return L.divIcon({
    className: 'alfinete-missao',
    html: `<span style="background:${cor}"></span>`,
    iconSize: [30, 30],
    iconAnchor: n ? [15 - Math.round(22 * Math.cos(n * 2.1)), 28 - Math.round(22 * Math.sin(n * 2.1))] : [15, 28],
  });
}

const escapar = (t) => String(t || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Mapa das missões (OpenStreetMap). Toque num alfinete para abrir a missão.
export default function MapaMissoes({ missoes, onSelecionar }) {
  const caixa = useRef(null);
  const mapa = useRef(null);
  const camada = useRef(null);
  const meuPonto = useRef(null);
  const [pontos, setPontos] = useState({});
  const [buscando, setBuscando] = useState(true);
  const [eu, setEu] = useState(null);
  const [erroLocal, setErroLocal] = useState('');
  const ajustou = useRef(false);

  // Cria o mapa uma vez.
  useEffect(() => {
    const m = L.map(caixa.current, { zoomControl: true, attributionControl: true }).setView(CENTRO_BRASIL, 4);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(m);
    camada.current = L.layerGroup().addTo(m);
    mapa.current = m;
    // O Ionic anima a tela: recalcula o tamanho quando a caixa muda.
    const observador = new ResizeObserver(() => m.invalidateSize());
    observador.observe(caixa.current);
    return () => {
      observador.disconnect();
      m.remove();
    };
  }, []);

  // Descobre as coordenadas de cada missão (cache primeiro, depois uma por segundo).
  useEffect(() => {
    let ativo = true;
    setBuscando(true);
    (async () => {
      for (const missao of missoes) {
        if (!ativo) return;
        if (pontos[missao.id] !== undefined) continue;
        const coords = await coordenadasDaMissao(missao);
        if (!ativo) return;
        setPontos((atual) => ({ ...atual, [missao.id]: coords }));
      }
      if (ativo) setBuscando(false);
    })();
    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missoes]);

  // Desenha os alfinetes.
  useEffect(() => {
    if (!mapa.current) return;
    camada.current.clearLayers();
    const marcados = [];
    const repetidos = new Map();
    missoes.forEach((missao) => {
      const original = pontos[missao.id];
      if (!original) return;
      // Várias missões na mesma cidade: espalha os alfinetes num pequeno círculo.
      const chave = `${original.lat.toFixed(4)},${original.lng.toFixed(4)}`;
      const n = repetidos.get(chave) || 0;
      repetidos.set(chave, n + 1);
      const p = original;
      const ring = getRing(missao.ring);
      const distancia = eu ? ` · ${distanciaKm(eu, p).toFixed(1)} km de você` : '';
      L.marker([p.lat, p.lng], { icon: alfinete(missao, n), title: missao.title })
        .bindTooltip(`<strong>${escapar(missao.title)}</strong><br>${escapar(ring.label)} · ${escapar(missao.location)}${distancia}`, {
          direction: 'top',
          offset: [0, -26],
        })
        .on('click', () => onSelecionar(missao))
        .addTo(camada.current);
      marcados.push([p.lat, p.lng]);
    });
    if (marcados.length && !ajustou.current && !buscando) {
      ajustou.current = true;
      mapa.current.fitBounds(marcados, { padding: [40, 40], maxZoom: 13 });
    }
  }, [missoes, pontos, eu, buscando, onSelecionar]);

  // "Perto de mim": só aqui o app pede a localização.
  const pertoDeMim = () => {
    setErroLocal('');
    if (!navigator.geolocation) return setErroLocal('Este aparelho não informa a localização.');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const p = { lat: coords.latitude, lng: coords.longitude };
        setEu(p);
        meuPonto.current?.remove();
        meuPonto.current = L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 })
          .bindTooltip('Você está aqui')
          .addTo(mapa.current);
        mapa.current.setView([p.lat, p.lng], 12);
      },
      () =>
        setErroLocal('Sem acesso à localização. Para liberar: Configurações do celular > Apps > Protetores da Terra > Permissões > Localização.'),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 5 * 60 * 1000 }
    );
  };

  const semLocal = missoes.filter((m) => pontos[m.id] === null).length;
  const proximas = eu
    ? missoes
        .filter((m) => pontos[m.id])
        .map((m) => ({ m, km: distanciaKm(eu, pontos[m.id]) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, 3)
    : [];

  return (
    <div className="space-y-3">
      <div className="relative isolate overflow-hidden rounded-2xl border border-border shadow-sm">
        <div ref={caixa} className="h-[60vh] min-h-80 w-full bg-foreground/5" role="region" aria-label="Mapa das missões" />
        <button
          type="button"
          onClick={pertoDeMim}
          className="absolute bottom-4 right-3 z-[500] inline-flex cursor-pointer items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-bold text-foreground shadow-lg active:scale-95"
        >
          <FaLocationCrosshairs aria-hidden="true" className="text-primary-text" /> Perto de mim
        </button>
        {buscando && (
          <span className="absolute left-3 top-3 z-[500] inline-flex items-center gap-2 rounded-full bg-card/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow">
            <FaMapLocationDot aria-hidden="true" className="animate-pulse text-primary-text" /> Localizando missões...
          </span>
        )}
      </div>

      {erroLocal && <p role="alert" className="text-sm font-semibold text-danger-text">{erroLocal}</p>}

      {proximas.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-sm font-bold text-foreground">Mais perto de você</p>
          <ul className="mt-2 space-y-1.5">
            {proximas.map(({ m, km }) => (
              <li key={m.id}>
                <button type="button" onClick={() => onSelecionar(m)} className="flex w-full cursor-pointer items-center gap-2 text-left text-sm">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${getRing(m.ring).bg}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-foreground">{m.title}</span>
                  <span className="shrink-0 font-semibold text-foreground-muted">{km.toFixed(1)} km</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {semLocal > 0 && !buscando && (
        <p className="text-xs text-foreground-muted">
          {semLocal} {semLocal === 1 ? 'missão não aparece' : 'missões não aparecem'} no mapa porque o local não foi encontrado. Use endereços com cidade (ex.: “Praça da Sé, São Paulo”).
        </p>
      )}
    </div>
  );
}

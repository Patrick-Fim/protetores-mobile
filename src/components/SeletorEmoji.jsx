import { useState } from 'react';

// Emojis por categoria (sem biblioteca externa).
const CATEGORIAS = [
  {
    id: 'carinhas',
    icone: '😀',
    rotulo: 'Carinhas',
    emojis: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😎 🤓 🥳 😏 😌 🤗 🤭 🤔 🤫 😐 😶 🙄 😬 😴 🤤 😮 😯 😲 🥺 😢 😭 😤 😠 😡 🤯 😳 🥵 🥶 😱 😨 😰 🤢 🤮 🤧 😷 🤒 🤕 🤠 🤡 👻 💀 👽 🤖 💩'.split(' '),
  },
  {
    id: 'gestos',
    icone: '👍',
    rotulo: 'Gestos',
    emojis: '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🤝 🙏 💪 🦾 ✍️ 🫶 👀 🧠 🫡'.split(' '),
  },
  {
    id: 'coracoes',
    icone: '❤️',
    rotulo: 'Corações',
    emojis: '❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✨ 🔥 ⭐ 🌟 💫 🎉 🎊 🏆 🥇 🎯 ✅ ❌ ⚠️'.split(' '),
  },
  {
    id: 'natureza',
    icone: '🌱',
    rotulo: 'Natureza',
    emojis: '🌍 🌎 🌏 🌱 🌿 ☘️ 🍀 🌳 🌲 🌴 🌵 🍃 🍂 🍁 🌻 🌼 🌸 🌺 🌷 🌹 🪴 💧 🌊 ☀️ 🌤️ ⛅ 🌧️ ⛈️ 🌈 ❄️ 🔥 🌪️ 🐝 🦋 🐞 🐢 🐟 🐬 🐳 🦜 🐦 🐶 🐱 🦊 🐻 🐼 🐨 🦁 🐸 🐒'.split(' '),
  },
  {
    id: 'objetos',
    icone: '♻️',
    rotulo: 'Objetos',
    emojis: '♻️ 🚮 🗑️ 🚲 🚶 🧤 🧹 🪣 🧴 🔋 💡 📢 📣 📍 🗺️ 📷 📸 📅 ⏰ 🏠 🏫 🏞️ ⛰️ 🏕️ 🚰 🚒 🚑 🚓 ☕ 🍎 🍉 🥗 🍕 🎵 ⚽ 🎮'.split(' '),
  },
];

// Grade de emojis em abas. onEscolher(emoji) é chamado a cada toque.
// simples: sem moldura própria (quando fica dentro de outro painel).
export default function SeletorEmoji({ onEscolher, className = '', simples = false }) {
  const [aba, setAba] = useState(CATEGORIAS[0].id);
  const categoria = CATEGORIAS.find((c) => c.id === aba);

  return (
    <div className={`overflow-hidden ${simples ? '' : 'rounded-2xl border border-border bg-card shadow-xl animate-scaleUp'} ${className}`}>
      <div role="tablist" aria-label="Categorias de emoji" className="flex border-b border-border">
        {CATEGORIAS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={aba === c.id}
            aria-label={c.rotulo}
            onClick={() => setAba(c.id)}
            className={`flex-1 cursor-pointer py-2 text-lg transition ${aba === c.id ? 'bg-primary/10' : 'opacity-60'}`}
          >
            {c.icone}
          </button>
        ))}
      </div>
      <div className="grid max-h-52 grid-cols-8 gap-0.5 overflow-y-auto p-2" role="tabpanel" aria-label={categoria.rotulo}>
        {categoria.emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onEscolher(emoji)}
            aria-label={`Emoji ${emoji}`}
            className="flex aspect-square cursor-pointer items-center justify-center rounded-lg text-2xl transition active:scale-90 active:bg-foreground/10"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

// Aplica o tema escuro antes de a página aparecer (evita piscar em branco).
// Fica num arquivo à parte porque a política de segurança do site (firebase.json) bloqueia scripts embutidos no HTML.
(function () {
  try {
    var t = localStorage.getItem('theme');
    var d = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (d) document.documentElement.classList.add('dark');
  } catch (e) {}
})();

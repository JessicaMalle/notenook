try {
  var s = localStorage.getItem('notenook-color-scheme');
  var meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', s ? s : 'dark');
  }
} catch (e) {}

function current() {
  return location.hash.replace(/^#/, "") || "/";
}

export const route = $state({ path: current() });

window.addEventListener("hashchange", () => {
  route.path = current();
  window.scrollTo(0, 0);
});

export function go(path) {
  location.hash = path;
}

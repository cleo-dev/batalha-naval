type Filho = Node | string | null | false;

/** Cria elementos sempre com texto puro: nada vindo do rival vira HTML. */
export function el<T extends keyof HTMLElementTagNameMap>(
  nome: T,
  atributos: Record<string, string | ((evento: Event) => void)> = {},
  ...filhos: Filho[]
): HTMLElementTagNameMap[T] {
  const elemento = document.createElement(nome);
  for (const [chave, valor] of Object.entries(atributos)) {
    if (typeof valor === 'function') elemento.addEventListener(chave, valor);
    else elemento.setAttribute(chave, valor);
  }
  elemento.append(...filhos.filter((f): f is Node | string => f !== null && f !== false));
  return elemento;
}

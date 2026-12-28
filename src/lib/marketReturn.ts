const KEY = 'dlm:mercado:v1';

export function rememberMarketSearch(search: string) {
  try {
    if (search) window.sessionStorage.setItem(KEY, search);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // sessionStorage may be unavailable
  }
}

/** The market with the filters last used in this tab. */
export function marketReturnHref(): string {
  try {
    const search = window.sessionStorage.getItem(KEY);
    return search ? `/mercado?${search}` : '/mercado';
  } catch {
    return '/mercado';
  }
}

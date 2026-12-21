import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Ruler, Utensils } from 'lucide-react';
import { PageHeader } from '../../components/PageHeader';

const TAB_KEY = 'treino:corpo-aba';

/** Subaba aberta por último (Medidas ou Alimentação), para a aba Corpo voltar nela. */
export function lastBodyTab(): string {
  try {
    return localStorage.getItem(TAB_KEY) === 'alimentacao' ? '/corpo/alimentacao' : '/corpo/medidas';
  } catch {
    return '/corpo/medidas';
  }
}

/** Título da aba Corpo e as subabas Medidas | Alimentação. */
export function BodyHeader() {
  const { pathname } = useLocation();
  useEffect(() => {
    const tab = pathname.startsWith('/corpo/alimentacao') ? 'alimentacao' : 'medidas';
    try {
      localStorage.setItem(TAB_KEY, tab);
    } catch {
      // Sem armazenamento: a aba Corpo abre em Medidas.
    }
  }, [pathname]);
  return (
    <>
      <PageHeader title="Corpo" />
      <nav className="segmented" aria-label="Seções da aba Corpo">
        <NavLink to="/corpo/medidas">
          <Ruler size={18} aria-hidden /> Medidas
        </NavLink>
        <NavLink to="/corpo/alimentacao">
          <Utensils size={18} aria-hidden /> Alimentação
        </NavLink>
      </nav>
    </>
  );
}

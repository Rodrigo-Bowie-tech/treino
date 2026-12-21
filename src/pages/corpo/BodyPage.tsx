import { Navigate, Route, Routes } from 'react-router-dom';
import { Utensils } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { BodyHeader, lastBodyTab } from './BodyHeader';
import { MeasuresPage } from './MeasuresPage';
import { MeasureFormPage } from './MeasureFormPage';

/** Aba Corpo: Medidas e Alimentação. */
export function BodyPage() {
  return (
    <Routes>
      <Route index element={<Navigate to={lastBodyTab()} replace />} />
      <Route path="medidas" element={<MeasuresPage />} />
      <Route path="medidas/nova" element={<MeasureFormPage />} />
      <Route path="medidas/:id" element={<MeasureFormPage />} />
      <Route
        path="alimentacao"
        element={
          <>
            <BodyHeader />
            <EmptyState icon={Utensils}>
              <p>A seção de alimentação chega na próxima etapa.</p>
            </EmptyState>
          </>
        }
      />
      <Route path="*" element={<Navigate to="/corpo" replace />} />
    </Routes>
  );
}

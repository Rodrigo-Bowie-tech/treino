import { Navigate, Route, Routes } from 'react-router-dom';
import { lastBodyTab } from './BodyHeader';
import { FoodPage } from './FoodPage';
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
      <Route path="alimentacao" element={<FoodPage />} />
      <Route path="*" element={<Navigate to="/corpo" replace />} />
    </Routes>
  );
}

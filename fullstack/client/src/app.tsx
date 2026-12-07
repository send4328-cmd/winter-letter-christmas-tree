import React from 'react';
import { Route, Routes } from 'react-router-dom';

import ExperiencePage from './pages/experience';
import NotFound from './pages/NotFound/NotFound';

const RoutesComponent = () => {
  return (
    <Routes>
      <Route index element={<ExperiencePage />} />
      <Route path="s/:code" element={<ExperiencePage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default RoutesComponent;

import { useEffect } from 'react';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './app/Layout';
import Home from './pages/Home';
import Agent from './pages/Agent';
import Factors from './pages/Factors';
import FactorDetail from './pages/FactorDetail';
import Strategies from './pages/Strategies';
import StrategyDetail from './pages/StrategyDetail';
import Backtest from './pages/Backtest';
import Runs from './pages/Runs';
import Design from './pages/Design';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="card grid place-items-center px-6 py-20 text-center">
      <div className="mono text-[11px] tracking-[0.2em] text-teal">404</div>
      <div className="mt-2 text-[15px] font-bold">页面不存在</div>
      <p className="mt-1 text-[12px] text-muted">链接可能已失效，或编号有误。</p>
      <Link
        to="/"
        className="mt-4 rounded-xl bg-navy px-4 py-2.5 text-[12px] font-semibold text-white transition hover:bg-navy-2"
      >
        回到首页
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="agent" element={<Agent />} />
          <Route path="factors" element={<Factors />} />
          <Route path="factors/:id" element={<FactorDetail />} />
          <Route path="strategies" element={<Strategies />} />
          <Route path="strategies/:id" element={<StrategyDetail />} />
          <Route path="backtest" element={<Backtest />} />
          <Route path="runs" element={<Runs />} />
          <Route path="design" element={<Design />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

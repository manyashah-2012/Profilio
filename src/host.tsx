import { createRoot } from 'react-dom/client';
import { HostApp } from './components/HostApp.tsx';
import './index.css';

createRoot(document.getElementById('host-root')!).render(<HostApp />);

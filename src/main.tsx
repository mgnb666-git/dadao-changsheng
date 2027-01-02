import { createRoot } from 'react-dom/client';
import App from './ui/App';
import './ui/styles/tokens.css';
import './ui/styles/base.css';
import './ui/styles/pages.css';
import './ui/styles/one-screen.css';
import './ui/styles/light-theme.css';
import './ui/styles/p2c-home.css';
import './ui/styles/p2c-map.css';
import './ui/styles/p2c-ending.css';
import './ui/styles/p2c-title.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('缺少根节点 #root');
createRoot(rootElement).render(<App />);

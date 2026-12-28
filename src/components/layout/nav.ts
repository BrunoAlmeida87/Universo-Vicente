import {
  BarChart3,
  BookA,
  BookHeart,
  CalendarDays,
  CalendarHeart,
  Clapperboard,
  Columns2,
  DatabaseBackup,
  GalleryVerticalEnd,
  GanttChart,
  Grid3x3,
  Home,
  Hourglass,
  Images,
  Mail,
  Map,
  Milestone,
  MoveHorizontal,
  Network,
  Ruler,
  Settings,
  Smile,
  Sparkles,
  Stars,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  description?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const TIMELINE_MODES: Array<NavItem & { id: string }> = [
  { id: 'vertical', to: '/explorar/vertical', label: 'Vertical', icon: GalleryVerticalEnd, description: 'A história contada mês a mês' },
  { id: 'horizontal', to: '/explorar/horizontal', label: 'Horizontal', icon: MoveHorizontal, description: 'Arraste e aproxime no tempo' },
  { id: 'categorias', to: '/explorar/categorias', label: 'Por categorias', icon: GanttChart, description: 'Áreas do desenvolvimento lado a lado' },
  { id: 'calendario', to: '/explorar/calendario', label: 'Calendário', icon: CalendarDays, description: 'Dias, meses e intensidade' },
  { id: 'arvore', to: '/explorar/arvore', label: 'Árvore', icon: Network, description: 'Conquistas e suas trilhas' },
  { id: 'constelacao', to: '/explorar/constelacao', label: 'Constelação', icon: Stars, description: 'Cada memória é uma estrela' },
  { id: 'livro', to: '/explorar/livro', label: 'Livro', icon: BookHeart, description: 'A biografia ilustrada' },
  { id: 'galeria', to: '/explorar/galeria', label: 'Galeria', icon: Images, description: 'Fotos e vídeos no tempo' },
];

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Universo',
    items: [
      { to: '/', label: 'Início', icon: Home },
      { to: '/explorar/vertical', label: 'Linhas do tempo', icon: Milestone },
      { to: '/painel', label: 'Painel', icon: BarChart3 },
    ],
  },
  {
    label: 'Vicente',
    items: [
      { to: '/primeiras-vezes', label: 'Primeiras vezes', icon: Sparkles },
      { to: '/dicionario', label: 'Dicionário', icon: BookA },
      { to: '/crescimento', label: 'Crescimento', icon: Ruler },
      { to: '/pessoas', label: 'Pessoas importantes', icon: Users },
      { to: '/mapa', label: 'Mapa de memórias', icon: Map },
    ],
  },
  {
    label: 'Viagens no tempo',
    items: [
      { to: '/neste-dia', label: 'Neste dia', icon: CalendarHeart },
      { to: '/maquina-do-tempo', label: 'Máquina do tempo', icon: Hourglass },
      { to: '/comparar', label: 'Compare dois momentos', icon: Columns2 },
      { to: '/retrospectiva', label: 'Retrospectiva anual', icon: Clapperboard },
      { to: '/pixels', label: 'Meu ano em pixels', icon: Grid3x3 },
      { to: '/historias', label: 'Frases e histórias', icon: Smile },
      { to: '/cartas', label: 'Cartas para o futuro', icon: Mail },
    ],
  },
  {
    label: 'Cuidar',
    items: [
      { to: '/dados', label: 'Backup e dados', icon: DatabaseBackup },
      { to: '/configuracoes', label: 'Configurações', icon: Settings },
    ],
  },
];

/** Rotas onde o filtro global influencia o conteúdo. */
export const FILTERABLE_PREFIXES = ['/explorar', '/painel', '/mapa', '/pixels'];

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronsLeft, ChevronsRight, Dices, Filter, Lock, Menu, Moon, Plus, Search, Sun, SunMoon, Eye, EyeOff, Zap, PenLine, FlaskConical } from 'lucide-react';
import { NAV_GROUPS, FILTERABLE_PREFIXES, type NavItem } from './nav';
import { Logo, Wordmark } from '@/components/illustrations/Brand';
import { Button, IconButton, Spinner } from '@/components/ui/primitives';
import { BottomSheet } from '@/components/ui/overlay';
import { useUI } from '@/stores/ui';
import { useSession } from '@/stores/session';
import { useFilters } from '@/stores/filters';
import { useSettings } from '@/stores/settings';
import { useData } from '@/stores/data';
import { countActiveFilters } from '@/lib/filters';
import { cn } from '@/lib/cn';
import { useIsDesktop } from '@/hooks/useAppData';
import { FilterPanel } from '@/components/filters/FilterPanel';
import { EventDetailDrawer } from '@/components/events/EventDetail';
import { QuickAddModal } from '@/components/events/QuickAdd';
import { SurpriseModal } from '@/features/surprise/SurpriseModal';
import { ErrorBoundary } from '@/components/ui/feedback';

function useAutoLock() {
  const space = useSession((s) => s.space);
  const lock = useSession((s) => s.lock);
  const minutes = useSettings((s) => s.autoLockMinutes);
  const remembered = useSession((s) => s.deviceRemembered);
  useEffect(() => {
    if (space !== 'private' || !minutes || remembered) return;
    let last = Date.now();
    const bump = () => (last = Date.now());
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const check = () => {
      if (Date.now() - last > minutes * 60_000) lock();
    };
    const id = window.setInterval(check, 15_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [space, minutes, lock, remembered]);
}

function isActivePath(pathname: string, to: string) {
  if (to === '/') return pathname === '/';
  if (to.startsWith('/explorar')) return pathname.startsWith('/explorar');
  return pathname === to || pathname.startsWith(`${to}/`);
}

function NavEntry({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const active = isActivePath(pathname, item.to);
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-2xl px-3 py-2 text-[14px] font-semibold transition-colors nav-entry',
        active ? 'bg-surface text-ink shadow-soft' : 'text-ink-soft hover:bg-surface/70 hover:text-ink',
        collapsed && 'justify-center px-0',
      )}
    >
      {active && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-gold" aria-hidden />}
      <Icon className={cn('size-[18px] shrink-0', active ? 'text-ink' : 'text-ink-faint group-hover:text-ink')} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </NavLink>
  );
}

function ThemeToggle() {
  const theme = useUI((s) => s.theme);
  const setTheme = useUI((s) => s.setTheme);
  const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : SunMoon;
  const label = theme === 'light' ? 'Tema claro (mudar para escuro)' : theme === 'dark' ? 'Tema escuro (mudar para automático)' : 'Tema automático (mudar para claro)';
  return (
    <IconButton label={label} onClick={() => setTheme(next)}>
      <Icon className="size-[18px]" />
    </IconButton>
  );
}

function Sidebar() {
  const collapsed = useUI((s) => s.sidebarCollapsed);
  const toggle = useUI((s) => s.toggleSidebar);
  const setSurprise = useUI((s) => s.setSurpriseOpen);
  const space = useSession((s) => s.space);
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface-2/60 backdrop-blur-sm transition-[width] duration-300 lg:flex',
        collapsed ? 'w-[76px]' : 'w-[264px]',
      )}
      aria-label="Navegação principal"
    >
      <div className={cn('flex items-center gap-3 px-4 pt-5 pb-4 sidebar-brand', collapsed && 'justify-center px-0')}>
        <NavLink to="/" className="flex items-center gap-3" aria-label={collapsed ? 'Universo Vicente — início' : undefined}>
          <Logo />
          {!collapsed && <Wordmark />}
          {!collapsed && <span className="sr-only"> — início</span>}
        </NavLink>
      </div>
      <nav className="sidebar-scroll flex-1 space-y-5 overflow-y-auto px-3 pb-4 scrollbar-soft">
        {NAV_GROUPS.map((g) => (
          <div key={g.label}>
            {!collapsed && <p className="mb-1.5 px-3 text-[10.5px] font-bold tracking-[0.16em] text-ink-faint uppercase nav-group-label">{g.label}</p>}
            <div className="space-y-0.5">
              {g.items.map((item) => (
                <NavEntry key={item.to} item={item} collapsed={collapsed} />
              ))}
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setSurprise(true)}
          className={cn(
            'flex w-full items-center gap-3 rounded-2xl border border-dashed border-line-strong px-3 py-2.5 text-[14px] font-semibold text-ink-soft transition hover:border-gold hover:text-ink nav-entry',
            collapsed && 'justify-center px-0',
          )}
          title="Memória surpresa"
        >
          <Dices className="size-[18px] text-gold" />
          {!collapsed && 'Memória surpresa'}
        </button>
      </nav>
      <div className={cn('flex items-center gap-1 border-t border-line px-3 py-3', collapsed ? 'flex-col' : 'justify-between')}>
        {!collapsed && (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold',
              space === 'demo' ? 'bg-honey/40 text-honey-deep dark:text-honey' : 'bg-sage/35 text-sage-deep dark:text-sage',
            )}
          >
            {space === 'demo' ? <FlaskConical className="size-3" /> : <Lock className="size-3" />}
            {space === 'demo' ? 'Demonstração' : 'Cofre privado'}
          </span>
        )}
        <IconButton label={collapsed ? 'Expandir menu' : 'Recolher menu'} onClick={toggle} size="sm">
          {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
        </IconButton>
      </div>
    </aside>
  );
}

function MobileMoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const setSurprise = useUI((s) => s.setSurpriseOpen);
  return (
    <BottomSheet open={open} onClose={onClose} title="Explorar o universo">
      <div className="space-y-5 pb-4">
        {NAV_GROUPS.map((g) => (
          <div key={g.label}>
            <p className="mb-2 text-[10.5px] font-bold tracking-[0.16em] text-ink-faint uppercase">{g.label}</p>
            <div className="grid grid-cols-2 gap-2">
              {g.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface-2/60 px-3 py-3 text-[13.5px] font-semibold text-ink"
                  >
                    <Icon className="size-[18px] shrink-0 text-ink-faint" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
        <Button
          variant="gold"
          className="w-full"
          icon={<Dices className="size-4" />}
          onClick={() => {
            onClose();
            setSurprise(true);
          }}
        >
          Memória surpresa
        </Button>
      </div>
    </BottomSheet>
  );
}

function BottomNav({ onMore }: { onMore: () => void }) {
  const { pathname } = useLocation();
  const setQuickAdd = useUI((s) => s.setQuickAddOpen);
  const items: NavItem[] = [NAV_GROUPS[0].items[0], NAV_GROUPS[0].items[1]];
  const right: NavItem[] = [NAV_GROUPS[0].items[2]];
  const Item = ({ item }: { item: NavItem }) => {
    const Icon = item.icon;
    const active = isActivePath(pathname, item.to);
    return (
      <NavLink
        to={item.to}
        className={cn('flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-semibold', active ? 'text-ink' : 'text-ink-faint')}
        aria-current={active ? 'page' : undefined}
      >
        <Icon className="size-[22px]" />
        <span>{item.label === 'Linhas do tempo' ? 'Explorar' : item.label}</span>
      </NavLink>
    );
  };
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/92 backdrop-blur-lg safe-bottom lg:hidden" aria-label="Navegação">
      <div className="mx-auto flex max-w-lg items-stretch px-2">
        {items.map((i) => (
          <Item key={i.to} item={i} />
        ))}
        <div className="flex flex-1 items-start justify-center">
          <button
            type="button"
            onClick={() => setQuickAdd(true)}
            className="-mt-5 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lift ring-4 ring-bg transition active:scale-95"
            aria-label="Registrar nova memória"
          >
            <Plus className="size-6" />
          </button>
        </div>
        {right.map((i) => (
          <Item key={i.to} item={i} />
        ))}
        <button type="button" onClick={onMore} className="flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-semibold text-ink-faint">
          <Menu className="size-[22px]" />
          <span>Mais</span>
        </button>
      </div>
    </nav>
  );
}

function Topbar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const filter = useFilters((s) => s.filter);
  const patch = useFilters((s) => s.patch);
  const panelOpen = useUI((s) => s.filterPanelOpen);
  const setPanel = useUI((s) => s.setFilterPanelOpen);
  const setQuickAdd = useUI((s) => s.setQuickAddOpen);
  const discreet = useUI((s) => s.discreet);
  const setDiscreet = useUI((s) => s.setDiscreet);
  const space = useSession((s) => s.space);
  const lock = useSession((s) => s.lock);
  const active = countActiveFilters(filter);
  const filterable = FILTERABLE_PREFIXES.some((p) => pathname.startsWith(p));
  const [searchOpen, setSearchOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === '/' || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) && !(e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) {
        e.preventDefault();
        setSearchOpen(true);
        window.setTimeout(() => inputRef.current?.focus(), 10);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submitSearch = () => {
    if (!filterable) navigate('/explorar/vertical');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/85 backdrop-blur-lg" data-no-print>
      <div className="flex h-16 items-center gap-2 px-4 sm:px-6">
        <NavLink to="/" className="flex items-center gap-2 lg:hidden" aria-label="Início">
          <Logo className="size-8" />
        </NavLink>
        <div className={cn('relative min-w-0 flex-1', !searchOpen && 'hidden sm:block')}>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={filter.text}
            onChange={(e) => patch({ text: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && submitSearch()}
            onBlur={() => !filter.text && setSearchOpen(false)}
            placeholder="Buscar memórias, palavras, pessoas, lugares…"
            aria-label="Buscar memórias"
            className="h-10 w-full max-w-xl rounded-full border border-line bg-surface pr-4 pl-10 text-sm text-ink placeholder:text-ink-faint focus:border-focus focus:ring-2 focus:ring-focus/20 focus:outline-none"
          />
        </div>
        <div className={cn('flex-1 sm:hidden', searchOpen && 'hidden')} />
        <div className="flex items-center gap-1">
          <IconButton
            label="Buscar"
            className="sm:hidden"
            onClick={() => {
              setSearchOpen(true);
              window.setTimeout(() => inputRef.current?.focus(), 10);
            }}
          >
            <Search className="size-[18px]" />
          </IconButton>
          <div className="relative">
            <IconButton label={`Filtros${active ? ` (${active} ${active === 1 ? 'ativo' : 'ativos'})` : ''}`} active={panelOpen} onClick={() => setPanel(!panelOpen)}>
              <Filter className="size-[18px]" />
            </IconButton>
            {active > 0 && (
              <span className="pointer-events-none absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-terracotta text-[10px] font-bold text-navy-900">
                {active}
              </span>
            )}
          </div>
          <IconButton label={discreet ? 'Sair do modo discreto' : 'Modo discreto (ocultar fotos e dados sensíveis)'} onClick={() => setDiscreet(!discreet)} active={discreet}>
            {discreet ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </IconButton>
          <ThemeToggle />
          {space === 'private' && (
            <IconButton label="Bloquear cofre agora" onClick={lock}>
              <Lock className="size-[18px]" />
            </IconButton>
          )}
          <div className="ml-1 hidden items-center gap-1.5 lg:flex">
            <Button variant="secondary" size="md" icon={<Zap className="size-4" />} onClick={() => setQuickAdd(true)}>
              Registro rápido
            </Button>
            <Button variant="primary" icon={<PenLine className="size-4" />} onClick={() => navigate('/memoria/nova')}>
              Nova memória
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}

function DemoRibbon() {
  const space = useSession((s) => s.space);
  const isFictional = useData((s) => s.profile.isFictional);
  const goToPrivate = useSession((s) => s.goToPrivate);
  if (space !== 'demo') return null;
  return (
    <div
      className="flex items-center justify-center gap-x-3 bg-honey/35 px-4 py-1.5 text-center text-[12.5px] font-medium text-navy-900 dark:bg-honey/15 dark:text-honey"
      data-no-print
    >
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      <span className="sm:hidden">Demonstração · dados fictícios</span>
      <span className="hidden sm:inline">Modo demonstração — {isFictional ? 'todos os dados, nomes e imagens são fictícios.' : 'espaço de testes.'}</span>
      <button type="button" onClick={() => void goToPrivate()} className="shrink-0 font-bold underline underline-offset-2">
        <span className="sm:hidden">Meu cofre</span>
        <span className="hidden sm:inline">Ir para o meu cofre privado</span>
      </button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  useAutoLock();
  const isDesktop = useIsDesktop();
  const panelOpen = useUI((s) => s.filterPanelOpen);
  const setPanel = useUI((s) => s.setFilterPanelOpen);
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex min-h-dvh bg-bg paper-grain">
      {/* Com HashRouter, um href="#conteudo" mudaria a rota: o foco é movido por script. */}
      <a
        href="#conteudo"
        onClick={(e) => {
          e.preventDefault();
          const main = document.getElementById('conteudo');
          main?.focus();
          main?.scrollIntoView({ block: 'start' });
        }}
        className="sr-only z-[200] rounded-full bg-accent px-4 py-2 text-accent-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <DemoRibbon />
        <Topbar />
        <div className="flex min-w-0 flex-1">
          <main id="conteudo" className="min-w-0 flex-1 pb-28 lg:pb-10" tabIndex={-1}>
            <ErrorBoundary key={pathname}>
              <Suspense
                fallback={
                  <div className="flex justify-center py-24">
                    <Spinner />
                  </div>
                }
              >
                {children}
              </Suspense>
            </ErrorBoundary>
          </main>
          <AnimatePresence>
            {isDesktop && panelOpen && (
              <motion.aside
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 340, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="sticky top-16 hidden h-[calc(100dvh-4rem)] shrink-0 overflow-hidden border-l border-line bg-surface/70 backdrop-blur lg:block"
                aria-label="Filtros"
              >
                <div className="h-full w-[340px]">
                  <FilterPanel onClose={() => setPanel(false)} />
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      </div>
      {!isDesktop && (
        <BottomSheet open={panelOpen} onClose={() => setPanel(false)} title="Filtros">
          <FilterPanel embedded onClose={() => setPanel(false)} />
        </BottomSheet>
      )}
      {!pathname.startsWith('/memoria/') && <BottomNav onMore={() => setMoreOpen(true)} />}
      <MobileMoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
      <EventDetailDrawer />
      <QuickAddModal />
      <SurpriseModal />
    </div>
  );
}

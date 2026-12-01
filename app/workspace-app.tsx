"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  LayoutGrid,
  Store as StoreIcon,
  Package,
  Users,
  ShoppingBag,
  MessageCircle,
  Bot,
  Plug,
  Settings,
  ArrowUpRight,
  Plus,
  ChevronDown,
  ArrowRight,
  Search,
  MoreHorizontal,
  Check,
  CheckCircle2,
  Download,
  Upload,
  X,
  ChevronRight,
  Sparkles,
  Globe,
  Camera,
  Send,
  ShieldCheck,
  Menu,
  RefreshCw,
  Tag,
  Wallet,
  BookOpen,
  SlidersHorizontal,
  LifeBuoy,
  Layers,
  TriangleAlert,
  Link2,
  Megaphone,
} from "lucide-react";
import {
  type Workspace,
  type Store,
  type Entry,
  type Agent,
  type Order,
} from "../lib/domain";
import { codRisk } from "../lib/risk";
import {
  type ConversationSummary,
  type ConversationMessage,
  type ConversationAdvisor,
  CONVERSATION_SALES_STAGE_LABELS,
  CONVERSATION_SALES_STAGES,
} from "../lib/conversations";
import { type WorkspaceSnapshotSummary } from "../lib/workspace-snapshots";
import { type PaymentAttachment } from "../lib/payment-attachments";
import { type KnowledgeDocumentSummary } from "../lib/knowledge";
import { SalesActivity, OperationsRail } from "./glass-widgets";
type Page =
  | "overview"
  | "stores"
  | "dashboard"
  | "products"
  | "contacts"
  | "orders"
  | "agent"
  | "library"
  | "channels"
  | "conversations"
  | "promotions"
  | "integrations"
  | "metrics"
  | "ads"
  | "settings";
type Modal = { kind: string; data?: any } | null;
type ProviderKey = Agent["provider"];
type ProviderStatus = { configured: boolean; model: string; label: string };
type WebChatChannel = { slug: string; storeId: string; enabled: boolean };
type WhatsAppChannel = {
  storeId: string;
  phoneNumberId: string;
  businessAccountId: string;
  displayPhoneNumber: string;
  enabled: boolean;
};
type WhatsAppDiagnostic = {
  phoneNumberId: string;
  status: string;
  error: string | null;
  receivedAt: string;
  processedAt: string | null;
};
const providerLabels: Record<ProviderKey, string> = {
  gemini: "Gemini",
  anthropic: "Claude",
  openai: "ChatGPT",
};
const money = (n: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(
    n,
  );
const date = (v: string) =>
  new Date(v).toLocaleDateString("es-PE", { day: "2-digit", month: "short" });
const initials = (s: string) =>
  s
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const refundedAmount = (o: Order) =>
  cents((o.refunds || []).reduce((sum, r) => sum + r.amount, 0));
const paidAmount = (o: Order) =>
  o.payments
    ? Math.max(
        0,
        cents(
          o.payments.reduce((sum, p) => sum + p.amount, 0) - refundedAmount(o),
        ),
      )
    : o.paymentStatus === "Pagado"
      ? o.total
      : 0;
const remainingAmount = (o: Order) =>
  Math.max(0, cents(o.total - paidAmount(o)));
const paymentPlanLabel = (o: Order) =>
  o.paymentPlan === "province-advance"
    ? "Provincia · pago manual"
    : o.paymentPlan === "lima-cod"
      ? "Lima · pago manual"
      : "Registro anterior";
const paymentStatusLabel = (status: string) =>
  status === "Pagado"
    ? "Pago completado"
    : status === "Parcial"
      ? "Pago parcial"
      : "Pago pendiente";
const names: Record<Page, string> = {
  overview: "Vista general",
  stores: "Mis tiendas",
  dashboard: "Inicio de tienda",
  products: "Productos",
  contacts: "Clientes",
  orders: "Pedidos",
  agent: "Vendedor",
  library: "Biblioteca de ventas",
  channels: "Canales",
  conversations: "Conversaciones",
  promotions: "Promociones",
  integrations: "Integraciones",
  metrics: "Métricas",
  ads: "Publicidad",
  settings: "Configuración",
};
const channels = [
  {
    name: "WhatsApp",
    icon: MessageCircle,
    color: "green",
    description:
      "Atiende consultas y recibe pedidos desde tu número de negocio.",
    needs:
      "Requiere WhatsApp Business Platform, credenciales y un webhook para recibir mensajes.",
  },
  {
    name: "Instagram",
    icon: Camera,
    color: "plum",
    description: "Gestiona mensajes directos y consultas de tu comunidad.",
    needs:
      "Requiere una cuenta profesional de Instagram, permisos y la integración con Meta.",
  },
  {
    name: "Messenger",
    icon: MessageCircle,
    color: "blue",
    description: "Reúne las consultas de tu página de Facebook.",
    needs:
      "Requiere conectar tu página y habilitar los permisos de mensajería de Meta.",
  },
  {
    name: "Chat web",
    icon: Globe,
    color: "orange",
    description: "Un vendedor para las personas que visitan tu página.",
    needs:
      "Requiere publicar e integrar un widget y conectar un motor de respuestas.",
  },
];
const nav = [
  { id: "dashboard", name: "Inicio", icon: LayoutGrid },
  { id: "products", name: "Productos", icon: Package },
  { id: "promotions", name: "Promociones", icon: Tag },
  { id: "agent", name: "Vendedor", icon: Bot },
  { id: "library", name: "Biblioteca", icon: BookOpen },
  { id: "channels", name: "Canales", icon: Plug },
  { id: "integrations", name: "Integraciones", icon: Layers },
  { id: "contacts", name: "Clientes", icon: Users },
  { id: "conversations", name: "Conversaciones", icon: MessageCircle },
  { id: "orders", name: "Pedidos", icon: ShoppingBag },
  { id: "metrics", name: "Métricas", icon: SlidersHorizontal },
  { id: "ads", name: "Publicidad", icon: Megaphone },
] as const;
function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={"badge " + tone}>{children}</span>;
}
function Empty({
  icon: Icon = Package,
  title,
  body,
  action,
  label,
}: {
  icon?: any;
  title: string;
  body: string;
  action?: () => void;
  label?: string;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={26} />
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action && (
        <button className="btn primary" onClick={action}>
          <Plus size={16} />
          {label}
        </button>
      )}
    </div>
  );
}
export default function WorkspaceApp({ userName }: { userName: string }) {
  const [workspace, setWorkspace] = useState<Workspace>({ stores: [] });
  const [version, setVersion] = useState(0);
  const [accessRole, setAccessRole] = useState<"owner" | "admin">("owner");
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState<Page>("overview");
  const [modal, setModal] = useState<Modal>(null);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [menuOpen, setMenuOpen] = useState(false);
  const [storeDropdown, setStoreDropdown] = useState(false);
  const [tab, setTab] = useState("personalidad");
  const [mobile, setMobile] = useState(false);
  const [navExpanded, setNavExpanded] = useState(false);
  const [solidMode, setSolidMode] = useState(false);
  const [aiProviders, setAiProviders] = useState<
    Partial<Record<ProviderKey, ProviderStatus>>
  >({});
  const [webChats, setWebChats] = useState<WebChatChannel[]>([]);
  const [whatsappChannels, setWhatsappChannels] = useState<WhatsAppChannel[]>(
    [],
  );
  const [snapshots, setSnapshots] = useState<WorkspaceSnapshotSummary[]>([]);
  useEffect(() => {
    setSolidMode(localStorage.getItem("nexo-solid-mode") === "1");
  }, []);
  function requestNewStore() {
    if (workspace.stores.length >= 5) {
      setNotice("Ya tienes 5 tiendas: alcanzaste el límite de este espacio.");
      return;
    }
    setModal({ kind: "store" });
  }
  function toggleSurface() {
    setSolidMode((v) => {
      localStorage.setItem("nexo-solid-mode", v ? "0" : "1");
      return !v;
    });
  }
  const [chat, setChat] = useState<{ role: string; text: string }[]>([]);
  const [message, setMessage] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [conversationMessages, setConversationMessages] = useState<
    ConversationMessage[]
  >([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(
    null,
  );
  const [conversationBusy, setConversationBusy] = useState(false);
  const [salesStageCounts, setSalesStageCounts] = useState<
    Partial<Record<(typeof CONVERSATION_SALES_STAGES)[number], number>>
  >({});
  const [conversationAdvisors, setConversationAdvisors] = useState<
    ConversationAdvisor[]
  >([]);
  const [advisorFilter, setAdvisorFilter] = useState("all");
  const store = workspace.stores.find((s) => s.id === selected) || null;
  const activeProvider: ProviderKey = store?.agent.provider || "gemini";
  const activeProviderLabel = providerLabels[activeProvider];
  const activeAi = aiProviders[activeProvider];
  const activeAiReady = Boolean(activeAi?.configured);
  const allStores = workspace.stores;
  const actual = allStores.filter((s) => !s.demo);
  const scope = store ? [store] : allStores;
  const allOrders = scope.flatMap((s) =>
    s.orders.map((o) => ({ ...o, storeName: s.name, storeId: s.id })),
  );
  const orders = allOrders.filter((o) => o.status !== "Cancelado");
  const sales = orders.reduce((a, o) => a + paidAmount(o), 0);
  const clients = scope.reduce((a, s) => a + s.contacts.length, 0);
  const productCount = scope.reduce(
    (a, s) => a + s.products.filter((p) => p.active).length,
    0,
  );
  async function load() {
    setLoading(true);
    setFailure("");
    try {
      const r = await fetch("/api/workspace", { cache: "no-store" });
      const d: any = await r.json();
      if (!r.ok) throw new Error(d.error || "No se pudo cargar.");
      setWorkspace(d.workspace);
      setVersion(d.version);
      setAccessRole(d.access?.role === "admin" ? "admin" : "owner");
      try {
        const [ai, web, backups, whatsapp] = await Promise.all([
          fetch("/api/assistant", { cache: "no-store" }),
          fetch("/api/web-chat", { cache: "no-store" }),
          fetch("/api/backups", { cache: "no-store" }),
          fetch("/api/whatsapp", { cache: "no-store" }),
        ]);
        if (ai.ok) {
          const config: any = await ai.json();
          setAiProviders(config.providers || {});
        }
        if (web.ok) {
          const config: any = await web.json();
          setWebChats(config.channels || []);
        }
        if (backups.ok) {
          const config: any = await backups.json();
          setSnapshots(config.snapshots || []);
        }
        if (whatsapp.ok) {
          const config: any = await whatsapp.json();
          setWhatsappChannels(config.channels || []);
        }
      } catch {
        setAiProviders({});
      }
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  // Reload when the visible store scope changes; loadConversations intentionally stays outside dependencies.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (page === "conversations" || page === "metrics")
      void loadConversations();
  }, [page, selected]);
  useEffect(() => {
    setSearch("");
    setStatusFilter("Todos");
    setAdvisorFilter("all");
    setChat([]);
  }, [page, selected]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setModal(null);
        setStoreDropdown(false);
        setMobile(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setMenuOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  async function mutate(
    type: string,
    payload: any,
    success = "Cambios guardados",
  ) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, payload, version }),
      });
      const d: any = await r.json();
      if (!r.ok) throw new Error(d.error || "No se pudo guardar.");
      setWorkspace(d.workspace);
      setVersion(d.version);
      setAccessRole(d.access?.role === "admin" ? "admin" : "owner");
      setNotice(success);
      return d.workspace as Workspace;
    } catch (e) {
      setNotice((e as Error).message);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function sendTestMessage(text: string) {
    const value = text.trim();
    if (!store || !value || chatBusy) return;
    const history = chat.slice(-12).map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      text: item.text,
    }));
    const next = [...chat, { role: "user", text: value }];
    setChat(next);
    setMessage("");
    setChatBusy(true);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: store.id, message: value, history }),
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "El motor de IA no pudo responder.");
      setChat([...next, { role: "assistant", text: data.reply }]);
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setChatBusy(false);
    }
  }
  async function loadConversations(conversationId?: string) {
    setConversationBusy(true);
    try {
      const params = new URLSearchParams();
      if (store) params.set("storeId", store.id);
      if (conversationId) params.set("conversationId", conversationId);
      const response = await fetch("/api/conversations?" + params.toString(), {
        cache: "no-store",
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(
          data.error || "No se pudieron cargar las conversaciones.",
        );
      setConversations(data.conversations || []);
      setSalesStageCounts(data.salesStageCounts || {});
      setConversationAdvisors(data.advisors || []);
      if (conversationId) {
        setActiveConversation(conversationId);
        setConversationMessages(data.messages || []);
      } else if (
        activeConversation &&
        !data.conversations?.some(
          (item: ConversationSummary) => item.id === activeConversation,
        )
      ) {
        setActiveConversation(null);
        setConversationMessages([]);
      }
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setConversationBusy(false);
    }
  }
  async function conversationAction(payload: any, success?: string) {
    if (conversationBusy) return null;
    setConversationBusy(true);
    try {
      const response = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "No se pudo actualizar la conversación.");
      if (data.conversations) setConversations(data.conversations);
      if (data.messages) setConversationMessages(data.messages);
      if (success) setNotice(success);
      return data;
    } catch (error) {
      setNotice((error as Error).message);
      return null;
    } finally {
      setConversationBusy(false);
    }
  }
  async function sendCodConfirmation(storeId: string, orderId: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/cod-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, orderId }),
      });
      const data: any = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo enviar la confirmación.");
      setNotice("Confirmación enviada por WhatsApp");
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function toggleWebChat(storeId: string, enabled: boolean) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/web-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, enabled }),
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "No se pudo configurar el chat web.");
      setWebChats(data.channels || []);
      setNotice(enabled ? "Chat web activado" : "Chat web pausado");
      return true;
    } catch (error) {
      setNotice((error as Error).message);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function backupAction(
    payload: { action: "create" } | { action: "restore"; snapshotId: string },
  ) {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "No se pudo actualizar el respaldo.");
      setSnapshots(data.snapshots || []);
      if (data.workspace) {
        setWorkspace(data.workspace);
        setVersion(data.version);
        setSelected(null);
        setPage("overview");
        setModal(null);
      }
      setNotice(
        payload.action === "create"
          ? "Punto de recuperación creado"
          : "Espacio restaurado",
      );
      return data;
    } catch (error) {
      setNotice((error as Error).message);
      return null;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  function go(p: Page) {
    setPage(p);
    setModal(null);
    setMobile(false);
    setMenuOpen(false);
  }
  function openStore(id: string, p: Page = "dashboard") {
    setSelected(id);
    setStoreDropdown(false);
    go(p);
  }
  function exportData() {
    const data = store
      ? {
          formatVersion: 1,
          exportedAt: new Date().toISOString(),
          stores: [store],
        }
      : {
          formatVersion: 1,
          exportedAt: new Date().toISOString(),
          stores: allStores,
        };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = store ? "nexo-tienda.json" : "nexo-mis-tiendas.json";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Exportación descargada.");
  }
  const statusTone = (s: string) =>
    s === "Entregado" || s === "Pagado"
      ? "green"
      : s === "Cancelado" || s === "Inactivo"
        ? "neutral"
        : s === "Pendiente"
          ? "orange"
          : "plum";
  function storeRequired(content: () => React.ReactNode) {
    return store ? (
      content()
    ) : (
      <Empty
        icon={StoreIcon}
        title="Elige una tienda para continuar"
        body="Cada tienda tiene sus propios productos, clientes, pedidos y vendedor."
        action={() => go("stores")}
        label="Ver mis tiendas"
      />
    );
  }
  function Heading({
    title,
    body,
    action,
    label,
    icon: Icon = Plus,
  }: {
    title: string;
    body: string;
    action?: () => void;
    label?: string;
    icon?: any;
  }) {
    return (
      <div className="section-heading">
        <div>
          <h1>{title}</h1>
          <p>{body}</p>
        </div>
        {action && (
          <button className="btn primary" onClick={action}>
            <Icon size={17} />
            {label}
          </button>
        )}
      </div>
    );
  }
  function metricsCards() {
    return (
      <div className="stats-grid">
        {[
          {
            label: "Ventas cobradas",
            value: money(sales),
            icon: Wallet,
            detail: "Pagos registrados, sin cancelados",
            tone: "plum",
          },
          {
            label: "Pedidos registrados",
            value: String(allOrders.length),
            icon: ShoppingBag,
            detail: `${orders.filter((o) => o.status === "Pendiente").length} pendientes por confirmar`,
            tone: "orange",
          },
          {
            label: "Clientes",
            value: String(clients),
            icon: Users,
            detail: store
              ? "Contactos de esta tienda"
              : "Contactos en todas tus tiendas",
            tone: "green",
          },
          {
            label: "Productos activos",
            value: String(productCount),
            icon: Package,
            detail: store
              ? "Disponibles en tu catálogo"
              : `${allStores.length} tiendas en tu espacio`,
            tone: "blue",
          },
        ].map((x) => (
          <div className="stat" key={x.label}>
            <div className="stat-label">
              {x.label}
              <span className={"icon-tile " + x.tone}>
                <x.icon size={16} />
              </span>
            </div>
            <strong>{x.value}</strong>
            <small>{x.detail}</small>
          </div>
        ))}
      </div>
    );
  }
  function storeCard(s: Store) {
    const so = s.orders.filter((o) => o.status !== "Cancelado");
    return (
      <article className="store-card" key={s.id}>
        <div className="store-card-top">
          <span className={"store-avatar " + s.color}>{initials(s.name)}</span>
          <Badge tone={s.demo ? "orange" : "green"}>
            {s.demo ? "Ejemplo" : "Mi tienda"}
          </Badge>
          <button
            className="icon-button push"
            title={"Editar " + s.name}
            onClick={() => setModal({ kind: "store", data: s })}
          >
            <MoreHorizontal size={20} />
          </button>
        </div>
        <h3>{s.name}</h3>
        <p>{s.category}</p>
        <div className="store-numbers">
          <div>
            <strong>{money(so.reduce((a, o) => a + paidAmount(o), 0))}</strong>
            <small>Cobrado</small>
          </div>
          <div>
            <strong>{s.products.length}</strong>
            <small>Productos</small>
          </div>
          <div>
            <strong>{s.orders.length}</strong>
            <small>Pedidos</small>
          </div>
        </div>
        <div className="store-card-foot">
          <span className="dot-status">
            <i />
            Canales pendientes
          </span>
          <button className="text-button" onClick={() => openStore(s.id)}>
            Gestionar <ArrowUpRight size={16} />
          </button>
        </div>
      </article>
    );
  }
  function recentOrders() {
    return (
      <div className="panel">
        <div className="panel-title">
          <div>
            <h3>Últimos pedidos</h3>
            <p>La actividad más reciente de tus tiendas.</p>
          </div>
          <button className="text-button" onClick={() => go("orders")}>
            Ver pedidos <ArrowRight size={15} />
          </button>
        </div>
        {allOrders.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pedido / cliente</th>
                  {!store && <th>Tienda</th>}
                  <th>Total</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {[...allOrders]
                  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                  .slice(0, 5)
                  .map((o) => (
                    <tr key={o.id}>
                      <td>
                        <button
                          className="cell-button"
                          onClick={() => {
                            if (!store) setSelected(o.storeId);
                            setModal({
                              kind: "orderDetail",
                              data: { ...o, storeId: o.storeId },
                            });
                          }}
                        >
                          {o.number}
                          <small>{o.customer}</small>
                        </button>
                      </td>
                      {!store && <td>{o.storeName}</td>}
                      <td>{money(o.total)}</td>
                      <td>
                        <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mini-empty">
            <ShoppingBag size={28} />
            <h4>Tus próximos pedidos aparecerán aquí</h4>
            <p>Registra una venta para empezar a medir tu negocio.</p>
          </div>
        )}
      </div>
    );
  }
  function overview() {
    return (
      <>
        <div className="eyebrow">TU CENTRO DE OPERACIONES</div>
        <Heading
          title={`Hola, ${userName.split(" ")[0]} ✨`}
          body="Un buen día para hacer crecer tus tiendas."
          action={() => requestNewStore()}
          label="Nueva tienda"
        />
        {allStores.some((s) => s.demo) && (
          <div className="inline-note orange">
            <TriangleAlert size={17} />
            Las tiendas marcadas como «Ejemplo» contienen datos ficticios y
            están incluidas en este resumen.
          </div>
        )}
        {metricsCards()}
        <div className="activity-grid">
          <SalesActivity orders={allOrders} />
          <div className="focus-card">
            <span className="focus-icon">
              <StoreIcon size={30} />
            </span>
            <Badge tone="light">TU ESPACIO MULTITIENDA</Badge>
            <h2>
              Todo empieza
              <br />
              con una idea.
            </h2>
            <p>Crea un espacio para cada marca y mantén el control de todas.</p>
            <button className="btn primary" onClick={() => requestNewStore()}>
              {allStores.length ? "Añadir tienda" : "Crear mi primera tienda"}
              <ArrowUpRight size={16} />
            </button>
          </div>
        </div>
        <div className="section-subtitle">
          <h2>
            Mis tiendas <span className="count">{allStores.length}</span>
          </h2>
          <button className="text-button" onClick={() => go("stores")}>
            Ver todas <ArrowRight size={16} />
          </button>
        </div>
        {allStores.length ? (
          <div className="store-grid">
            {allStores.slice(0, 3).map(storeCard)}
          </div>
        ) : (
          <div className="start-grid">
            <div className="start-card">
              <span className="step-number">01</span>
              <h3>Crea tu primera tienda</h3>
              <p>
                Elige un nombre y una categoría. Puedes gestionar hasta cinco
                tiendas en este espacio.
              </p>
              <button className="text-button" onClick={() => requestNewStore()}>
                Crear tienda <ArrowRight size={16} />
              </button>
            </div>
            <div className="start-card">
              <span className="step-number">02</span>
              <h3>Prepara tu catálogo</h3>
              <p>
                Organiza productos, precios y stock de forma independiente para
                cada marca.
              </p>
              <span className="muted small">Después de crear una tienda</span>
            </div>
            <div className="start-card">
              <span className="step-number">03</span>
              <h3>Explora con ejemplos</h3>
              <p>
                Prueba el sistema con tres tiendas ficticias antes de empezar
                con tus datos.
              </p>
              <button
                className="text-button"
                disabled={busy}
                onClick={() =>
                  mutate("demo.load", {}, "Tres tiendas de ejemplo creadas.")
                }
              >
                Cargar ejemplos <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}
        <div className="two-column">
          {recentOrders()}
          <div className="panel checklist">
            <div className="panel-title">
              <h3>Tu siguiente paso</h3>
              <span className="icon-tile plum">
                <Sparkles size={16} />
              </span>
            </div>
            {[
              {
                title: "Crear tus tiendas",
                body: `${actual.length} tiendas propias creadas`,
                done: actual.length > 0,
                fn: () => go("stores"),
              },
              {
                title: "Completar el catálogo",
                body: "Productos, precios y disponibilidad",
                done: productCount > 0,
                fn: () => {
                  if (allStores.length) openStore(allStores[0].id, "products");
                  else requestNewStore();
                },
              },
              {
                title: "Configurar el vendedor",
                body: "Personalidad y políticas por tienda",
                done: allStores.some((s) => s.agent.description),
                fn: () => {
                  if (allStores.length) openStore(allStores[0].id, "agent");
                  else requestNewStore();
                },
              },
              {
                title: "Conectar canales",
                body: "Pendiente de integración externa",
                done: false,
                fn: () => go("channels"),
              },
            ].map((x, i) => (
              <button className="checklist-row" onClick={x.fn} key={x.title}>
                <span className={"check-circle " + (x.done ? "done" : "")}>
                  {x.done ? <Check size={12} /> : i + 1}
                </span>
                <span>
                  <b>{x.title}</b>
                  <small>{x.body}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }
  function storesPage() {
    return (
      <>
        <Heading
          title="Un espacio para cada marca"
          body="Gestiona todas tus tiendas sin mezclar productos, clientes ni pedidos."
          action={() => requestNewStore()}
          label="Nueva tienda"
        />
        <div className="toolbar">
          <label className="search-field">
            <Search size={17} />
            <input
              placeholder="Buscar una tienda…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <span className="muted small">
            {allStores.length} / 5 tiendas · moneda S/ PEN
          </span>
        </div>
        {allStores.length ? (
          <div className="store-grid">
            {allStores
              .filter((s) =>
                (s.name + " " + s.category)
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map(storeCard)}
          </div>
        ) : (
          <Empty
            icon={StoreIcon}
            title="Aquí comienza tu próxima tienda"
            body="Crea un espacio independiente para cada negocio y gestiónalos todos desde Nexo."
            action={() => requestNewStore()}
            label="Crear mi primera tienda"
          />
        )}
      </>
    );
  }
  function dashboard() {
    return storeRequired(() => {
      const s = store!;
      const steps = [
        {
          title: "Tu negocio",
          text: "Define la identidad y los datos de tu marca.",
          icon: StoreIcon,
          done: !!s.agent.description,
          page: "agent",
        },
        {
          title: "Tu catálogo",
          text: "Agrega productos, precios y stock disponible.",
          icon: Package,
          done: s.products.length > 0,
          page: "products",
        },
        {
          title: "Tu vendedor",
          text: "Prepara mensajes, políticas y preguntas frecuentes.",
          icon: Bot,
          done: s.faqs.length > 0 || !!s.agent.shipping,
          page: "agent",
        },
        {
          title: "Tus canales",
          text: "Revisa las conexiones necesarias para vender.",
          icon: Plug,
          done: false,
          page: "channels",
        },
      ];
      return (
        <>
          <div className="eyebrow">
            ESPACIO DE TIENDA {s.demo ? "· DATOS DE EJEMPLO" : ""}
          </div>
          <Heading
            title={s.name}
            body="Tu catálogo, tus clientes y tus ventas. Todo en su lugar."
            action={() => setModal({ kind: "order" })}
            label="Registrar pedido"
          />
          {metricsCards()}
          <div className="panel setup-panel">
            <div className="panel-title">
              <div>
                <h2>Preparemos tu tienda</h2>
                <p>
                  Completa la configuración y deja todo listo para tus ventas.
                </p>
              </div>
              <Badge tone="plum">
                {steps.filter((s) => s.done).length} de 4 pasos
              </Badge>
            </div>
            <div className="setup-grid">
              {steps.map((st, i) => (
                <button
                  className="setup-card"
                  onClick={() => go(st.page as Page)}
                  key={st.title}
                >
                  <span className={"icon-tile " + (st.done ? "green" : "plum")}>
                    <st.icon size={22} />
                  </span>
                  <small>PASO {i + 1}</small>
                  <h3>{st.title}</h3>
                  <p>{st.text}</p>
                  <span className="text-button">
                    {st.done ? "Revisar" : "Configurar"}{" "}
                    <ArrowRight size={15} />
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="two-column">
            {recentOrders()}
            <div className="panel">
              <div className="panel-title">
                <h3>Tu vendedor de prueba</h3>
                <Bot size={22} />
              </div>
              <div className="agent-preview">
                <span className="agent-avatar">
                  <Bot size={32} />
                </span>
                <h3>{s.agent.name}</h3>
                <Badge tone={activeAiReady ? "green" : "orange"}>
                  {activeProviderLabel}{" "}
                  {activeAiReady ? "conectado" : "pendiente"}
                </Badge>
                <p>
                  Prueba respuestas del catálogo y las preguntas frecuentes sin
                  enviar mensajes a clientes.
                </p>
                <button
                  className="btn secondary"
                  onClick={() => setModal({ kind: "test" })}
                >
                  Probar respuestas <ArrowUpRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </>
      );
    });
  }
  function productsPage() {
    return storeRequired(() => {
      const s = store!;
      const list = s.products.filter(
        (p) =>
          (p.name + " " + p.sku + " " + p.category)
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (statusFilter === "Todos" ||
            (statusFilter === "Activos" ? p.active : !p.active)),
      );
      return (
        <>
          <Heading
            title="Tu catálogo, siempre al día"
            body={`Productos de ${s.name}. Los cambios solo afectan a esta tienda.`}
            action={() => setModal({ kind: "product" })}
            label="Añadir producto"
          />
          <div className="toolbar">
            <label className="search-field">
              <Search size={17} />
              <input
                placeholder="Buscar por nombre, SKU o categoría…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select
              aria-label="Filtrar productos"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option>Todos</option>
              <option>Activos</option>
              <option>Archivados</option>
            </select>
            <span className="muted small">{list.length} productos</span>
          </div>
          <div className="panel">
            {list.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Categoría</th>
                      <th>Precio</th>
                      <th>Stock</th>
                      <th>Estado</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div className="product-cell">
                            <span className={"product-placeholder " + s.color}>
                              <Package size={22} />
                            </span>
                            <span>
                              <b>{p.name}</b>
                              <small>{p.sku || "Sin SKU"}</small>
                            </span>
                          </div>
                        </td>
                        <td>{p.category || "—"}</td>
                        <td>
                          <b>{money(p.price)}</b>
                        </td>
                        <td>
                          <Badge
                            tone={
                              p.stock === 0
                                ? "orange"
                                : p.stock < 6
                                  ? "orange"
                                  : "neutral"
                            }
                          >
                            {p.stock} unidades
                          </Badge>
                        </td>
                        <td>
                          <Badge tone={p.active ? "green" : "neutral"}>
                            {p.active ? "Activo" : "Archivado"}
                          </Badge>
                        </td>
                        <td>
                          <button
                            className="text-button"
                            onClick={() =>
                              setModal({ kind: "product", data: p })
                            }
                          >
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                title={
                  search
                    ? "No encontramos productos"
                    : "Tu primer producto te espera"
                }
                body="Añade nombre, precio y stock. Puedes editar o archivar los productos cuando lo necesites."
                action={() => setModal({ kind: "product" })}
                label="Añadir producto"
              />
            )}
          </div>
        </>
      );
    });
  }
  function contactsPage() {
    return storeRequired(() => {
      const list = store!.contacts.filter(
        (c) =>
          (c.name + " " + c.phone + " " + c.email)
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (statusFilter === "Todos" || c.stage === statusFilter),
      );
      return (
        <>
          <Heading
            title="Conoce a tus clientes"
            body={`Contactos y seguimiento comercial de ${store!.name}.`}
            action={() => setModal({ kind: "contact" })}
            label="Nuevo cliente"
          />
          <div className="toolbar">
            <label className="search-field">
              <Search size={17} />
              <input
                placeholder="Buscar nombre, teléfono o email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select
              value={statusFilter}
              aria-label="Filtrar clientes"
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {["Todos", "Nuevo", "En conversación", "Cliente", "Inactivo"].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </div>
          <div className="panel">
            {list.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Cliente</th>
                      <th>Teléfono</th>
                      <th>Estado</th>
                      <th>Pedidos</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <div className="product-cell">
                            <span className="contact-avatar">
                              {initials(c.name)}
                            </span>
                            <span>
                              <b>{c.name}</b>
                              <small>{c.email || "Sin email"}</small>
                            </span>
                          </div>
                        </td>
                        <td>{c.phone || "—"}</td>
                        <td>
                          <Badge
                            tone={c.stage === "Cliente" ? "green" : "plum"}
                          >
                            {c.stage}
                          </Badge>
                        </td>
                        <td>
                          {
                            store!.orders.filter((o) => o.contactId === c.id)
                              .length
                          }
                        </td>
                        <td>
                          <button
                            className="text-button"
                            onClick={() =>
                              setModal({ kind: "contact", data: c })
                            }
                          >
                            Ver ficha
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                icon={Users}
                title="Cada relación empieza con un contacto"
                body="Guarda los datos y notas de tus clientes para darles un mejor seguimiento."
                action={() => setModal({ kind: "contact" })}
                label="Nuevo cliente"
              />
            )}
          </div>
        </>
      );
    });
  }
  function ordersPage() {
    const list = allOrders.filter(
      (o) =>
        (o.number + " " + o.customer + " " + o.storeName)
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (statusFilter === "Todos" || o.status === statusFilter),
    );
    return (
      <>
        <Heading
          title="Cada pedido, bajo control"
          body={
            store
              ? `Pedidos de ${store.name}. El stock se actualiza al registrar una venta.`
              : "Pedidos de todas tus tiendas, reunidos en una sola vista."
          }
          action={store ? () => setModal({ kind: "order" }) : undefined}
          label="Registrar pedido"
        />
        <div className="toolbar">
          <label className="search-field">
            <Search size={17} />
            <input
              placeholder="Buscar pedido o cliente…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filtrar pedidos"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {[
              "Todos",
              "Pendiente",
              "Confirmado",
              "Enviado",
              "Entregado",
              "Cancelado",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="panel">
          {list.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Cliente</th>
                    {!store && <th>Tienda</th>}
                    <th>Fecha</th>
                    <th>Total</th>
                    <th>Estado</th>
                    <th>Pago</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <b>{o.number}</b>
                        <small>{o.channel}</small>
                      </td>
                      <td>{o.customer}</td>
                      {!store && <td>{o.storeName}</td>}
                      <td>{date(o.createdAt)}</td>
                      <td>{money(o.total)}</td>
                      <td>
                        <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                      </td>
                      <td>
                        <Badge tone={statusTone(o.paymentStatus)}>
                          {paymentStatusLabel(o.paymentStatus)}
                        </Badge>
                      </td>
                      <td>
                        <button
                          className="text-button"
                          onClick={() =>
                            setModal({ kind: "orderDetail", data: o })
                          }
                        >
                          Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              icon={ShoppingBag}
              title="Todo listo para tu próxima venta"
              body={
                store
                  ? "Añade al menos un producto y un cliente para registrar tu primer pedido."
                  : "Selecciona una tienda para registrar su primer pedido."
              }
              action={() =>
                store ? setModal({ kind: "order" }) : go("stores")
              }
              label={store ? "Registrar pedido" : "Elegir tienda"}
            />
          )}
        </div>
      </>
    );
  }
  function agentPage() {
    return storeRequired(() => {
      const s = store!;
      const tabs = [
        ["motor", "Motor de IA"],
        ["personalidad", "Personalidad"],
        ["negocio", "Mi negocio"],
        ["ventas", "Guion de ventas"],
        ["politicas", "Envíos y pagos"],
        ["faq", "Preguntas frecuentes"],
        ["reglas", "Flujos y reglas"],
      ];
      const enabledChannels = [
        whatsappChannels.some(
          (channel) => channel.storeId === s.id && channel.enabled,
        )
          ? "WhatsApp"
          : null,
        webChats.some((channel) => channel.storeId === s.id && channel.enabled)
          ? "Chat web"
          : null,
      ].filter(Boolean);
      const readinessMessage = activeAiReady
        ? `La clave de ${activeProviderLabel} está configurada. ${enabledChannels.length ? `Canales activos de esta tienda: ${enabledChannels.join(" y ")}. ` : ""}Usa «Probar respuestas» para comprobar que la IA responde.`
        : `${activeProviderLabel} está seleccionado para esta tienda. Falta añadir su clave de API como secreto del servidor.`;
      return (
        <>
          <Heading
            title="Un vendedor que conoce tu marca"
            body={`Configura cómo debe atender el vendedor de ${s.name}.`}
            action={() => setModal({ kind: "test" })}
            label="Probar respuestas"
            icon={MessageCircle}
          />
          <div className="tabs">
            {tabs.map(([v, n]) => (
              <button
                key={v}
                className={tab === v ? "active" : ""}
                onClick={() => setTab(v)}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="inline-note">
            <Bot size={17} />
            {readinessMessage}
          </div>
          {["motor", "personalidad", "negocio", "ventas", "politicas"].includes(
            tab,
          ) ? (
            <AgentForm
              key={s.id + tab}
              store={s}
              tab={tab}
              busy={busy}
              providers={aiProviders}
              onSave={async (a) => {
                await mutate("agent.save", { storeId: s.id, ...a });
              }}
            />
          ) : (
            entryList(
              tab === "faq" ? "faq" : "rule",
              tab === "faq" ? s.faqs : s.rules,
            )
          )}
        </>
      );
    });
  }
  function entryList(kind: string, items: Entry[]) {
    return (
      <div className="panel">
        <div className="panel-title">
          <div>
            <h3>
              {kind === "faq"
                ? "Respuestas que tu vendedor debe conocer"
                : kind === "rule"
                  ? "Reglas de atención"
                  : "Promociones de la tienda"}
            </h3>
            <p>
              {kind === "rule"
                ? "El motor seleccionado utilizará estas instrucciones al preparar sus respuestas."
                : kind === "promotion"
                  ? "Registro informativo. Los descuentos no se aplican automáticamente a los pedidos."
                  : "El motor seleccionado utilizará estas respuestas como conocimiento de la tienda."}
            </p>
          </div>
          <button className="btn secondary" onClick={() => setModal({ kind })}>
            <Plus size={16} />
            Añadir
          </button>
        </div>
        {items.length ? (
          <div className="entry-list">
            {items.map((x) => (
              <button
                className="entry-row"
                key={x.id}
                onClick={() => setModal({ kind, data: x })}
              >
                <span className="icon-tile plum">
                  {kind === "faq" ? (
                    <BookOpen size={18} />
                  ) : kind === "rule" ? (
                    <Layers size={18} />
                  ) : (
                    <Tag size={18} />
                  )}
                </span>
                <span>
                  <b>{x.title}</b>
                  <p>{x.content}</p>
                </span>
                <Badge tone={x.active ? "green" : "neutral"}>
                  {x.active ? "Activo" : "Inactivo"}
                </Badge>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        ) : (
          <Empty
            icon={
              kind === "rule" ? Layers : kind === "promotion" ? Tag : BookOpen
            }
            title={
              kind === "rule"
                ? "Define cómo se debe atender"
                : kind === "promotion"
                  ? "Prepara tu próxima promoción"
                  : "Responde una vez, reutiliza después"
            }
            body="Añade información específica de esta tienda para mantener una atención consistente."
            action={() => setModal({ kind })}
            label="Añadir"
          />
        )}
      </div>
    );
  }
  function libraryPage() {
    return storeRequired(() => (
      <KnowledgeLibrary
        storeId={store!.id}
        storeName={store!.name}
        onNotice={setNotice}
      />
    ));
  }
  function channelsPage() {
    const currentWeb = store
      ? webChats.find((item) => item.storeId === store.id)
      : undefined;
    const currentWhatsApp = store
      ? whatsappChannels.find((item) => item.storeId === store.id)
      : undefined;
    return (
      <>
        <Heading
          title="Cada canal, una nueva oportunidad"
          body="Conecta cada tienda con su chat web y su número de WhatsApp Business."
        />
        <div className="inline-note">
          <Plug size={17} />
          {currentWhatsApp?.enabled
            ? "WhatsApp está conectado y sus mensajes llegarán a la bandeja de Nexo."
            : currentWeb?.enabled
              ? "El chat web ya recibe conversaciones. Ahora puedes preparar WhatsApp."
              : "Selecciona una tienda y configura su primer canal."}
        </div>
        <div className="channel-grid">
          {channels.map((c) => {
            const connected =
              (c.name === "Chat web" && Boolean(currentWeb?.enabled)) ||
              (c.name === "WhatsApp" && Boolean(currentWhatsApp?.enabled));
            return (
              <div className="panel channel-card" key={c.name}>
                <div className="channel-top">
                  <span className={"channel-icon " + c.color}>
                    <c.icon size={25} />
                  </span>
                  <Badge tone={connected ? "green" : "neutral"}>
                    {connected ? "Conectado" : "Pendiente"}
                  </Badge>
                </div>
                <h3>{c.name}</h3>
                <p>{c.description}</p>
                <button
                  className="btn secondary"
                  onClick={() => setModal({ kind: "channel", data: c })}
                >
                  {c.name === "Chat web" || c.name === "WhatsApp"
                    ? "Configurar"
                    : "Ver requisitos"}{" "}
                  <ArrowUpRight size={15} />
                </button>
              </div>
            );
          })}
        </div>
        <div className="panel connection-note">
          <ShieldCheck size={26} />
          <div>
            <h3>Una conexión independiente por tienda</h3>
            <p>
              Cada marca tiene su propio número o enlace, bandeja e
              instrucciones de atención.
            </p>
          </div>
        </div>
      </>
    );
  }
  function integrationsPage() {
    const items = [
      {
        name: "Gemini",
        provider: "gemini" as ProviderKey,
        desc: "Modelos de Google para el vendedor, con catálogo e instrucciones por tienda.",
        icon: Sparkles,
      },
      {
        name: "Claude",
        provider: "anthropic" as ProviderKey,
        desc: "Modelos de Anthropic disponibles como motor alternativo para cada tienda.",
        icon: Bot,
      },
      {
        name: "ChatGPT",
        provider: "openai" as ProviderKey,
        desc: "Modelos de OpenAI mediante su API, independientes del inicio de sesión.",
        icon: MessageCircle,
      },
      {
        name: "Automatizaciones",
        desc: "Conexiones con canales, pagos y flujos de tu negocio.",
        icon: Layers,
      },
    ];
    return (
      <>
        <Heading
          title="Elige el cerebro de cada tienda"
          body="Nexo puede utilizar Gemini, Claude o ChatGPT con la misma configuración comercial y de privacidad."
        />
        <div className="channel-grid">
          {items.map((x, i) => {
            const ready = x.provider
              ? Boolean(aiProviders[x.provider]?.configured)
              : false;
            return (
              <div className="panel channel-card" key={x.name}>
                <div className="channel-top">
                  <span
                    className={
                      "channel-icon " + ["plum", "green", "blue", "orange"][i]
                    }
                  >
                    <x.icon size={25} />
                  </span>
                  <Badge tone={ready ? "green" : "neutral"}>
                    {ready ? "Conectado" : "Pendiente"}
                  </Badge>
                </div>
                <h3>{x.name}</h3>
                <p>{x.desc}</p>
                <button
                  className="text-button"
                  onClick={() => setModal({ kind: "integration", data: x })}
                >
                  Ver configuración <ArrowRight size={16} />
                </button>
              </div>
            );
          })}
        </div>
      </>
    );
  }
  function metricsPage() {
    const conversationTotal = CONVERSATION_SALES_STAGES.reduce(
      (sum, stage) => sum + (salesStageCounts[stage] || 0),
      0,
    );
    return (
      <>
        <Heading
          title="Decisiones con datos de tus ventas"
          body={
            store
              ? `Resumen de todo el historial de ${store.name}.`
              : "Resumen de todo el historial registrado. Los pedidos de ejemplo se identifican por tienda."
          }
        />
        {metricsCards()}
        <div className="two-column">
          <div className="panel">
            <div className="panel-title">
              <h3>Pedidos por estado</h3>
              <span className="muted small">Todo el historial</span>
            </div>
            <div className="bars">
              {[
                "Pendiente",
                "Confirmado",
                "Enviado",
                "Entregado",
                "Cancelado",
              ].map((s) => {
                const n = allOrders.filter((o) => o.status === s).length;
                return (
                  <div className="bar-row" key={s}>
                    <span>{s}</span>
                    <div className="bar-track">
                      <i
                        style={{
                          width:
                            (allOrders.length
                              ? (n / allOrders.length) * 100
                              : 0) + "%",
                        }}
                      />
                    </div>
                    <b>{n}</b>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="panel">
            <div className="panel-title">
              <h3>Ventas cobradas por tienda</h3>
              <Wallet size={19} />
            </div>
            <div className="bars">
              {scope.length ? (
                scope.map((s) => {
                  const v = s.orders
                    .filter((o) => o.status !== "Cancelado")
                    .reduce((a, o) => a + paidAmount(o), 0);
                  return (
                    <div className="revenue-row" key={s.id}>
                      <span className={"store-avatar mini " + s.color}>
                        {initials(s.name)}
                      </span>
                      <span>
                        {s.name}
                        {s.demo && <small>Ejemplo</small>}
                      </span>
                      <b>{money(v)}</b>
                    </div>
                  );
                })
              ) : (
                <p className="muted">Crea una tienda para empezar.</p>
              )}
            </div>
          </div>
        </div>
        <div className="panel">
          <div className="panel-title">
            <div>
              <h3>Avance de conversaciones</h3>
              <p>Etapa comercial marcada por el equipo.</p>
            </div>
            <Badge tone={salesStageCounts.won ? "green" : "neutral"}>
              {salesStageCounts.won || 0} ventas cerradas
            </Badge>
          </div>
          {conversationTotal ? (
            <div className="bars">
              {CONVERSATION_SALES_STAGES.map((stage) => {
                const n = salesStageCounts[stage] || 0;
                return (
                  <div className="bar-row" key={stage}>
                    <span>{CONVERSATION_SALES_STAGE_LABELS[stage]}</span>
                    <div className="bar-track">
                      <i
                        style={{ width: (n / conversationTotal) * 100 + "%" }}
                      />
                    </div>
                    <b>{n}</b>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mini-empty">
              <MessageCircle size={28} />
              <h4>Aún no hay conversaciones clasificadas</h4>
              <p>
                Actualiza la etapa desde la bandeja para medir interés y
                cierres.
              </p>
            </div>
          )}
        </div>
        <div className="inline-note">
          <BookOpen size={17} />
          «Ventas cobradas» suma los pagos registrados y excluye pedidos
          cancelados. Las etapas de conversación son seguimiento comercial
          manual y no sustituyen los pedidos ni pagos registrados.
        </div>
      </>
    );
  }
  function adsPage() {
    return <AdsIntelligencePanel store={store} onNotice={setNotice} />;
  }
  function settingsPage() {
    return (
      <>
        <Heading
          title="Tu espacio de trabajo"
          body="Controla los datos de tu negocio y revisa lo que está disponible."
        />
        <div className="settings-grid">
          <div className="panel">
            <div className="panel-title">
              <h3>
                {store ? "Identidad de la tienda" : "Configuración general"}
              </h3>
              <Settings size={20} />
            </div>
            <div className="settings-content">
              {store ? (
                <>
                  <div className="product-cell">
                    <span className={"store-avatar " + store.color}>
                      {initials(store.name)}
                    </span>
                    <span>
                      <b>{store.name}</b>
                      <small>{store.category}</small>
                    </span>
                  </div>
                  <button
                    className="btn secondary"
                    onClick={() => setModal({ kind: "store", data: store })}
                  >
                    Editar tienda
                  </button>
                </>
              ) : (
                <>
                  <h3>Un propietario, varias tiendas</h3>
                  <p>
                    Tus datos están vinculados a tu cuenta. Puedes crear hasta 5
                    tiendas y cambiar entre ellas desde el menú lateral.
                  </p>
                  <Badge tone="green">
                    <ShieldCheck size={13} /> Acceso con tu cuenta de ChatGPT
                  </Badge>
                </>
              )}
              <hr />
              <h4>Datos y respaldo</h4>
              <p>
                {accessRole === "owner"
                  ? "Descarga una copia JSON o restaura un respaldo completo de Nexo. Restaurar reemplaza todas las tiendas del espacio compartido."
                  : "Descarga una copia JSON del contenido disponible. Solo la propietaria puede restaurar todo el espacio."}
              </p>
              <div className="backup-actions">
                <button className="btn secondary" onClick={exportData}>
                  <Download size={16} />
                  Exportar datos
                </button>
                {accessRole === "owner" && (
                  <>
                    <button
                      className="btn secondary"
                      onClick={() => setModal({ kind: "backups" })}
                    >
                      <RefreshCw size={16} />
                      Recuperación automática
                    </button>
                    <button
                      className="btn secondary"
                      onClick={() => setModal({ kind: "import" })}
                    >
                      <Upload size={16} />
                      Restaurar archivo
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="panel">
            <div className="panel-title">
              <h3>Estado de esta versión</h3>
              <Badge tone="plum">Versión inicial</Badge>
            </div>
            <div className="readiness">
              {[
                ["Tiendas, catálogo y clientes", true],
                ["Pedidos y control de stock", true],
                ["Pagos y saldos manuales", true],
                ["Comprobantes adjuntos protegidos", true],
                ["Biblioteca de ventas por tienda", true],
                ["Conocimiento detallado de productos", true],
                ["Exportar y restaurar respaldos", true],
                ["Recuperación automática", true],
                ["Configuración por tienda", true],
                ["Asignación a asesores", true],
                ["Guardado en el servidor", true],
                [
                  "WhatsApp por tienda",
                  whatsappChannels.some((item) => item.enabled),
                ],
                ["Instagram", false],
                ...(["gemini", "anthropic", "openai"] as ProviderKey[]).map(
                  (provider) => [
                    `${providerLabels[provider]} ${aiProviders[provider]?.configured ? "conectado" : "(requiere clave)"}`,
                    Boolean(aiProviders[provider]?.configured),
                  ],
                ),
                ["Cobro y conciliación automática", false],
                ["Campañas y anuncios", false],
              ].map(([n, v]) => (
                <div key={String(n)}>
                  <span>{n}</span>
                  <Badge tone={v ? "green" : "neutral"}>
                    {v ? "Disponible" : "Pendiente"}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
        {store && (
          <div className="panel modules-panel">
            <div className="panel-title">
              <div>
                <h3>Módulos de la tienda</h3>
                <p>
                  Activa herramientas opcionales para organizar la operación de
                  esta tienda.
                </p>
              </div>
            </div>
            {[
              [
                "wholesale",
                "Ventas mayoristas",
                "Precios por volumen y cantidades mínimas.",
              ],
              [
                "advisors",
                "Equipo de asesores",
                "Asigna conversaciones y filtra la bandeja por responsable.",
              ],
            ].map(([key, title, body]) => (
              <div className="module-row" key={key}>
                <span className="icon-tile plum">
                  {key === "wholesale" ? (
                    <Package size={20} />
                  ) : (
                    <Users size={20} />
                  )}
                </span>
                <div>
                  <b>{title}</b>
                  <p>{body}</p>
                </div>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={store.modules[key as keyof typeof store.modules]}
                    disabled={busy}
                    onChange={(e) =>
                      mutate("modules.save", {
                        storeId: store.id,
                        ...store.modules,
                        [key]: e.target.checked,
                      })
                    }
                  />
                  <span />
                </label>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }
  function conversationsPage() {
    const active = conversations.find((item) => item.id === activeConversation);
    const conversationStore = workspace.stores.find(
      (item) => item.id === active?.storeId,
    );
    const conversationAssistantLabel =
      providerLabels[conversationStore?.agent.provider || "gemini"];
    const statusLabel = (value: string) =>
      value === "open"
        ? "Abierta"
        : value === "waiting"
          ? "Esperando cliente"
          : "Cerrada";
    const advisorLabel = (userId: string | null) =>
      conversationAdvisors.find((item) => item.userId === userId)?.email ||
      "Sin asignar";
    const visibleConversations = conversations.filter(
      (item) =>
        advisorFilter === "all" ||
        (advisorFilter === "unassigned"
          ? !item.assignedUserId
          : item.assignedUserId === advisorFilter),
    );
    const advisorsEnabled = Boolean(conversationStore?.modules.advisors);
    return (
      <>
        <Heading
          title="Conversaciones que se convierten en ventas"
          body={
            store
              ? `Bandeja de ${store.name}.`
              : "Bandeja compartida de todas tus tiendas."
          }
          action={store ? () => setModal({ kind: "conversation" }) : undefined}
          label="Registrar conversación"
          icon={MessageCircle}
        />
        <div className="toolbar">
          <label>
            Responsable
            <select
              value={advisorFilter}
              onChange={(e) => setAdvisorFilter(e.target.value)}
            >
              <option value="all">Todo el equipo</option>
              <option value="unassigned">Sin asignar</option>
              {conversationAdvisors.map((advisor) => (
                <option key={advisor.userId} value={advisor.userId}>
                  {advisor.email}
                  {advisor.role === "owner" ? " · propietaria" : ""}
                </option>
              ))}
            </select>
          </label>
          <span className="muted small">
            {visibleConversations.length} conversaciones visibles
          </span>
        </div>
        {store && !store.modules.advisors && (
          <div className="inline-note">
            <Users size={17} />
            Activa «Equipo de asesores» en Configuración para asignar
            responsables en esta tienda.
          </div>
        )}
        <div className="conversation-layout panel">
          <aside className="conversation-list">
            <div className="conversation-list-title">
              <b>{visibleConversations.length} conversaciones</b>
              <button
                className="icon-button"
                disabled={conversationBusy}
                onClick={() =>
                  void loadConversations(activeConversation || undefined)
                }
                title="Actualizar"
              >
                <RefreshCw size={15} />
              </button>
            </div>
            {conversationBusy && !visibleConversations.length ? (
              <div className="conversation-placeholder">Cargando…</div>
            ) : visibleConversations.length ? (
              visibleConversations.map((item) => (
                <button
                  key={item.id}
                  className={item.id === activeConversation ? "active" : ""}
                  onClick={() => void loadConversations(item.id)}
                >
                  <span className="contact-avatar">
                    {initials(item.customerName)}
                  </span>
                  <span>
                    <b>{item.customerName}</b>
                    <small>
                      {item.storeName} · {item.channel} ·{" "}
                      {
                        CONVERSATION_SALES_STAGE_LABELS[
                          item.salesStage || "inquiry"
                        ]
                      }
                    </small>
                    <p>{item.lastMessagePreview}</p>
                  </span>
                  <Badge
                    tone={
                      item.status === "open"
                        ? "orange"
                        : item.status === "closed"
                          ? "neutral"
                          : "plum"
                    }
                  >
                    {statusLabel(item.status)}
                  </Badge>
                </button>
              ))
            ) : (
              <div className="conversation-placeholder">
                <MessageCircle size={28} />
                <b>Sin conversaciones</b>
                <p>
                  {store
                    ? "Registra una consulta recibida para probar el flujo del equipo."
                    : "Selecciona una tienda para registrar la primera."}
                </p>
              </div>
            )}
          </aside>
          <section className="conversation-detail">
            {active ? (
              <>
                <header>
                  <div>
                    <h3>{active.customerName}</h3>
                    <p>
                      {active.storeName} · {active.channel} ·{" "}
                      {advisorLabel(active.assignedUserId)}
                    </p>
                  </div>
                  <div className="conversation-controls">
                    <select
                      aria-label="Responsable"
                      value={active.assignedUserId || ""}
                      disabled={conversationBusy || !advisorsEnabled}
                      onChange={async (e) => {
                        const assignedUserId = e.target.value || null;
                        const result = await conversationAction(
                          {
                            action: "assign",
                            conversationId: active.id,
                            assignedUserId,
                          },
                          assignedUserId
                            ? "Conversación asignada"
                            : "Conversación sin responsable",
                        );
                        if (result) void loadConversations(active.id);
                      }}
                    >
                      <option value="">Sin asignar</option>
                      {conversationAdvisors.map((advisor) => (
                        <option key={advisor.userId} value={advisor.userId}>
                          {advisor.email}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Etapa comercial"
                      value={active.salesStage || "inquiry"}
                      disabled={conversationBusy}
                      onChange={async (e) => {
                        const salesStage = e.target.value;
                        const result = await conversationAction(
                          {
                            action: "stage",
                            conversationId: active.id,
                            salesStage,
                          },
                          "Etapa comercial actualizada",
                        );
                        if (result) void loadConversations(active.id);
                      }}
                    >
                      {CONVERSATION_SALES_STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {CONVERSATION_SALES_STAGE_LABELS[stage]}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Estado de conversación"
                      value={active.status}
                      disabled={conversationBusy}
                      onChange={async (e) => {
                        const value = e.target.value;
                        const result = await conversationAction(
                          {
                            action: "status",
                            conversationId: active.id,
                            status: value,
                          },
                          "Estado actualizado",
                        );
                        if (result) void loadConversations(active.id);
                      }}
                    >
                      <option value="open">Abierta</option>
                      <option value="waiting">Esperando cliente</option>
                      <option value="closed">Cerrada</option>
                    </select>
                    <button
                      className="btn small-btn secondary"
                      disabled={conversationBusy}
                      onClick={async () => {
                        const mode = active.mode === "ai" ? "human" : "ai";
                        const result = await conversationAction(
                          { action: "mode", conversationId: active.id, mode },
                          mode === "human"
                            ? "Asignada al equipo"
                            : "Marcada para responder con IA",
                        );
                        if (result) void loadConversations(active.id);
                      }}
                    >
                      {active.mode === "human" ? (
                        <Users size={14} />
                      ) : (
                        <Bot size={14} />
                      )}{" "}
                      {active.mode === "human"
                        ? "Asignada al equipo"
                        : "Preparada para IA"}
                    </button>
                  </div>
                </header>
                <div className="conversation-thread">
                  {conversationMessages.map((item) => (
                    <div
                      key={item.id}
                      className={"conversation-message " + item.sender}
                    >
                      <small>
                        {item.sender === "customer"
                          ? active.customerName
                          : item.sender === "assistant"
                            ? conversationAssistantLabel
                            : "Equipo"}
                      </small>
                      <p>{item.body}</p>
                      <time>
                        {new Date(item.createdAt).toLocaleTimeString("es-PE", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>
                  ))}
                </div>
                <form
                  className="conversation-reply"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const text = String(new FormData(form).get("text") || "");
                    const result = await conversationAction(
                      { action: "message", conversationId: active.id, text },
                      "Respuesta guardada",
                    );
                    if (result) {
                      form.reset();
                      void loadConversations(active.id);
                    }
                  }}
                >
                  <input
                    name="text"
                    required
                    maxLength={2000}
                    placeholder="Escribe una respuesta del equipo…"
                  />
                  <button className="btn primary" disabled={conversationBusy}>
                    <Send size={16} />
                    Enviar
                  </button>
                </form>
              </>
            ) : (
              <div className="conversation-placeholder">
                <MessageCircle size={34} />
                <b>Selecciona una conversación</b>
                <p>
                  Aquí verás el historial y podrás decidir si responde la IA o
                  una persona.
                </p>
              </div>
            )}
          </section>
        </div>
        <div className="inline-note">
          <ShieldCheck size={17} />
          La bandeja conserva el historial y la transferencia al equipo. En
          conversaciones de WhatsApp conectadas, las respuestas del equipo se
          envían al cliente.
        </div>
      </>
    );
  }
  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const d = Object.fromEntries(f.entries()) as any;
    const m = modal!;
    let type = "",
      payload: any = { storeId: store?.id, ...d };
    if (m.kind === "store") {
      type = m.data ? "store.update" : "store.create";
      payload = { ...d, ...(m.data ? { storeId: m.data.id } : {}) };
    }
    if (m.kind === "product") {
      type = "product.save";
      payload = {
        ...payload,
        id: m.data?.id,
        price: Number(d.price),
        stock: Number(d.stock),
        active: d.active === "on",
      };
    }
    if (m.kind === "contact") {
      type = "contact.save";
      payload = { ...payload, id: m.data?.id };
    }
    if (["faq", "rule", "promotion"].includes(m.kind)) {
      type = m.kind + ".save";
      payload = { ...payload, id: m.data?.id, active: d.active === "on" };
    }
    if (m.kind === "order") {
      type = "order.create";
      const rows = (
        Array.from(
          e.currentTarget.querySelectorAll("select[data-product]"),
        ) as any[]
      )
        .map((el: any) => ({
          productId: el.value,
          quantity: Number(
            (
              e.currentTarget.elements.namedItem(
                "qty-" + el.dataset.product,
              ) as HTMLInputElement
            ).value,
          ),
        }))
        .filter((x) => x.productId);
      payload = {
        storeId: store!.id,
        contactId: d.contactId,
        items: rows,
        channel: d.channel,
        notes: d.notes,
        paymentPlan: d.paymentPlan,
      };
    }
    const w = await mutate(type, payload);
    if (w) {
      setModal(null);
      if (m.kind === "store" && !m.data) {
        const id = w.stores[w.stores.length - 1].id;
        openStore(id);
      }
    }
  }
  function ModalContent() {
    if (!modal) return null;
    const d = modal.data || {};
    if (modal.kind === "backups")
      return (
        <>
          <ModalHeader
            title="Recuperación automática"
            sub="Últimas versiones protegidas de tus tiendas"
          />
          <div className="detail-body">
            <div className="inline-note">
              <ShieldCheck size={17} />
              Nexo guarda automáticamente la versión anterior cuando modificas
              el espacio. Antes de restaurar también protege el estado actual.
            </div>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => void backupAction({ action: "create" })}
            >
              <Download size={16} />
              {busy ? "Guardando…" : "Crear punto ahora"}
            </button>
            {snapshots.length ? (
              <div className="snapshot-list">
                {snapshots.map((snapshot) => (
                  <div className="snapshot-row" key={snapshot.id}>
                    <div>
                      <b>
                        {snapshot.reason === "manual"
                          ? "Creado manualmente"
                          : snapshot.reason === "before_restore"
                            ? "Antes de una restauración"
                            : "Copia automática"}
                      </b>
                      <small>
                        {new Date(snapshot.createdAt).toLocaleString("es-PE")} ·
                        versión {snapshot.workspaceVersion} ·{" "}
                        {Math.max(1, Math.ceil(snapshot.sizeBytes / 1024))} KB
                      </small>
                    </div>
                    <button
                      className="btn small-btn secondary"
                      disabled={busy}
                      onClick={() =>
                        void backupAction({
                          action: "restore",
                          snapshotId: snapshot.id,
                        })
                      }
                    >
                      Restaurar
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p>
                Todavía no hay puntos de recuperación. Se creará uno
                automáticamente antes del próximo cambio.
              </p>
            )}
          </div>
        </>
      );
    if (modal.kind === "conversation" && store)
      return (
        <>
          <ModalHeader
            title="Registrar conversación"
            sub={`${store.name} · consulta recibida fuera de Nexo`}
          />
          <form
            className="edit-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const values = Object.fromEntries(new FormData(form).entries());
              const result = await conversationAction(
                {
                  action: "create",
                  storeId: store.id,
                  customerName: values.customerName,
                  firstMessage: values.firstMessage,
                },
                "Conversación registrada",
              );
              if (result) {
                setModal(null);
                setPage("conversations");
                await loadConversations(result.conversationId);
              }
            }}
          >
            <div className="inline-note">
              <MessageCircle size={16} />
              Usa este formulario para registrar una consulta recibida por
              teléfono, presencialmente o en un canal todavía no conectado.
            </div>
            <Field
              label="Nombre del cliente"
              name="customerName"
              required
              maxLength={120}
            />
            <label>
              Primer mensaje
              <textarea
                name="firstMessage"
                required
                maxLength={2000}
                rows={5}
                placeholder="Escribe la consulta que recibiste…"
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="btn secondary"
                onClick={() => setModal(null)}
              >
                Cancelar
              </button>
              <button className="btn primary" disabled={conversationBusy}>
                {conversationBusy ? "Guardando…" : "Crear conversación"}
              </button>
            </div>
          </form>
        </>
      );
    if (modal.kind === "import")
      return (
        <>
          <ModalHeader
            title="Restaurar un respaldo"
            sub="Reemplaza las tiendas de este espacio compartido"
          />
          <ImportBackup
            busy={busy}
            onRestore={async (backup) => {
              const restored = await mutate(
                "workspace.import",
                { backup },
                "Respaldo restaurado",
              );
              if (restored) {
                setSelected(null);
                setPage("overview");
                setModal(null);
              }
            }}
          />
        </>
      );
    if (modal.kind === "orderDetail") {
      const s = workspace.stores.find((s) => s.id === d.storeId) || store;
      const o = s?.orders.find((o) => o.id === d.id);
      if (!o) return <p>Pedido no encontrado.</p>;
      const transitions: Record<string, string[]> = {
        Pendiente: ["Confirmado", "Cancelado"],
        Confirmado: ["Enviado", "Cancelado"],
        Enviado: ["Entregado"],
        Entregado: [],
        Cancelado: [],
      };
      const paid = paidAmount(o);
      const refunded = refundedAmount(o);
      const remaining = remainingAmount(o);
      return (
        <>
          <ModalHeader title={o.number} sub={`${s!.name} · ${o.customer}`} />
          <div className="detail-body">
            <div className="spread">
              <Badge tone={statusTone(o.status)}>{o.status}</Badge>
              <span className="muted small">
                {date(o.createdAt)} · {o.channel}
              </span>
            </div>
            {o.items.map((l) => (
              <div className="order-line" key={l.productId}>
                <div>
                  <b>{l.name}</b>
                  <small>
                    {l.quantity} × {money(l.price)}
                  </small>
                </div>
                <b>{money(l.price * l.quantity)}</b>
              </div>
            ))}
            <div className="order-total">
              <b>Total de productos</b>
              <strong>{money(o.total)}</strong>
            </div>
            <p className="muted">{o.notes || "Sin notas adicionales."}</p>
            {o.paymentPlan === "lima-cod" && o.status === "Pendiente" && (() => {
              const risk = codRisk(o, s!);
              return (
                <div className="payment-heading">
                  <div>
                    <b>Riesgo de contraentrega</b>
                    <small>{risk.reasons.join(" · ")}</small>
                  </div>
                  <Badge tone={risk.level === "bajo" ? "green" : "orange"}>
                    {"Riesgo " + risk.level}
                  </Badge>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => sendCodConfirmation(s!.id, o.id)}
                  >
                    Pedir confirmación por WhatsApp
                  </button>
                </div>
              );
            })()}
            <div className="payment-heading">
              <div>
                <b>Pagos del pedido</b>
                <small>{paymentPlanLabel(o)}</small>
              </div>
              <Badge tone={statusTone(o.paymentStatus)}>
                {paymentStatusLabel(o.paymentStatus)}
              </Badge>
            </div>
            <div className="payment-summary">
              <div>
                <span>Cobrado neto</span>
                <strong>{money(paid)}</strong>
              </div>
              {refunded > 0 && (
                <div>
                  <span>Reembolsado</span>
                  <strong>{money(refunded)}</strong>
                </div>
              )}
              <div>
                <span>Saldo</span>
                <strong>{money(remaining)}</strong>
              </div>
            </div>
            {o.payments?.length ? (
              <>
                <b className="payment-section-label">Pagos verificados</b>
                <div className="payment-list">
                  {o.payments.map((p) => (
                    <div className="payment-row" key={p.id}>
                      <div>
                        <b>
                          {money(p.amount)} · {p.method}
                        </b>
                        <small>
                          {date(p.createdAt)}
                          {p.reference ? ` · ${p.reference}` : ""}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={busy}
                        aria-label="Eliminar abono"
                        onClick={() => {
                          if (confirm("¿Eliminar este abono del pedido?"))
                            void mutate(
                              "order.payment.remove",
                              {
                                storeId: s!.id,
                                orderId: o.id,
                                paymentId: p.id,
                              },
                              "Abono eliminado",
                            );
                        }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted small">
                {o.paymentStatus === "Pagado"
                  ? "Este pedido se marcó como pagado antes del nuevo registro manual de pagos."
                  : "Todavía no hay pagos registrados."}
              </p>
            )}
            {o.refunds?.length ? (
              <>
                <b className="payment-section-label">Reembolsos registrados</b>
                <div className="payment-list refund-list">
                  {o.refunds.map((r) => (
                    <div className="payment-row" key={r.id}>
                      <div>
                        <b>
                          − {money(r.amount)} · {r.method}
                        </b>
                        <small>
                          {date(r.createdAt)}
                          {r.reference ? ` · ${r.reference}` : ""}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={busy}
                        aria-label="Eliminar reembolso"
                        onClick={() => {
                          if (confirm("¿Eliminar este reembolso del pedido?"))
                            void mutate(
                              "order.refund.remove",
                              { storeId: s!.id, orderId: o.id, refundId: r.id },
                              "Reembolso eliminado",
                            );
                        }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
            {o.status !== "Cancelado" && remaining > 0 && (
              <form
                className="payment-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = Object.fromEntries(
                    new FormData(form).entries(),
                  ) as any;
                  const saved = await mutate(
                    "order.payment.add",
                    {
                      storeId: s!.id,
                      orderId: o.id,
                      amount: Number(f.amount),
                      method: f.method,
                      reference: f.reference,
                    },
                    "Pago registrado",
                  );
                  if (saved) form.reset();
                }}
              >
                <div className="inline-note">
                  Registra el pago solo después de verificarlo. Guardar una
                  referencia no adjunta ni valida un comprobante.
                </div>
                <div className="form-grid">
                  <Field
                    label="Monto pagado (S/)"
                    name="amount"
                    required
                    type="number"
                    min="0.01"
                    max={remaining}
                    step="0.01"
                  />
                  <label>
                    Método
                    <select name="method" required defaultValue="">
                      <option value="" disabled>
                        Selecciona el método
                      </option>
                      {[
                        "Yape",
                        "Plin",
                        "Transferencia",
                        "Efectivo",
                        "Tarjeta",
                        "Otro",
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <Field
                  label="Referencia opcional"
                  name="reference"
                  maxLength={120}
                  placeholder="Ej. operación 1234"
                />
                <button className="btn secondary" disabled={busy}>
                  <Wallet size={16} />
                  {busy ? "Guardando…" : "Registrar pago"}
                </button>
              </form>
            )}
            {Boolean(o.payments?.length) && (
              <PaymentAttachments
                storeId={s!.id}
                orderId={o.id}
                payments={o.payments || []}
                onNotice={setNotice}
              />
            )}
            {Boolean(o.payments?.length) && paid > 0 && (
              <form
                className="payment-form refund-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = Object.fromEntries(
                    new FormData(form).entries(),
                  ) as any;
                  const saved = await mutate(
                    "order.refund.add",
                    {
                      storeId: s!.id,
                      orderId: o.id,
                      amount: Number(f.amount),
                      method: f.method,
                      reference: f.reference,
                    },
                    "Reembolso registrado",
                  );
                  if (saved) form.reset();
                }}
              >
                <div className="inline-note orange">
                  Registra un reembolso únicamente después de devolver el
                  dinero. Esto ajusta el cobro, pero no repone productos al
                  stock.
                </div>
                <div className="form-grid">
                  <Field
                    label="Monto reembolsado (S/)"
                    name="amount"
                    required
                    type="number"
                    min="0.01"
                    max={paid}
                    step="0.01"
                  />
                  <label>
                    Método
                    <select name="method" required defaultValue="">
                      <option value="" disabled>
                        Selecciona el método
                      </option>
                      {[
                        "Yape",
                        "Plin",
                        "Transferencia",
                        "Efectivo",
                        "Tarjeta",
                        "Otro",
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <Field
                  label="Referencia opcional"
                  name="reference"
                  maxLength={120}
                  placeholder="Ej. devolución operación 1234"
                />
                <button className="btn secondary" disabled={busy}>
                  <Wallet size={16} />
                  {busy ? "Guardando…" : "Registrar reembolso"}
                </button>
              </form>
            )}
            <div className="inline-note">
              El estado del pedido, el pago y el stock se controlan por
              separado. Cancelar antes del envío repone el stock; los pagos y
              reembolsos permanecen registrados.
            </div>
            <div className="modal-actions">
              {transitions[o.status].map((v) => (
                <button
                  key={v}
                  disabled={busy}
                  className={
                    "btn " + (v === "Cancelado" ? "danger" : "primary")
                  }
                  onClick={() => {
                    if (
                      v === "Cancelado" &&
                      !confirm(
                        "¿Cancelar este pedido y devolver las unidades al stock? Los movimientos de dinero quedarán registrados.",
                      )
                    )
                      return;
                    void mutate("order.status", {
                      storeId: s!.id,
                      orderId: o.id,
                      status: v,
                    });
                  }}
                >
                  {v === "Cancelado"
                    ? "Cancelar pedido"
                    : "Marcar " + v.toLowerCase()}
                </button>
              ))}
            </div>
          </div>
        </>
      );
    }
    if (modal.kind === "test")
      return (
        <>
          <ModalHeader
            title={`Prueba tu vendedor con ${activeProviderLabel}`}
            sub={`${store?.name} · ${activeAi?.model || "modelo configurable"}`}
          />
          <div className="chat-warning">
            <ShieldCheck size={15} />
            La prueba envía a {activeProviderLabel} el catálogo y la
            configuración de esta tienda. No envía clientes, pedidos ni pagos.
          </div>
          <div className="chat-messages">
            {!chat.length ? (
              <div className="chat-intro">
                <span className="agent-avatar">
                  <Bot size={28} />
                </span>
                <h3>{store?.agent.name}</h3>
                <p>
                  Prueba «Hola», «Ver catálogo», un nombre de producto o
                  «Envíos».
                </p>
              </div>
            ) : (
              chat.map((m, i) => (
                <div key={i} className={"chat-bubble " + m.role}>
                  {m.text}
                </div>
              ))
            )}
            {chatBusy && <div className="chat-bubble assistant">Pensando…</div>}
          </div>
          <div className="chat-suggestions">
            {["Hola", "Ver catálogo", "Envíos", "Métodos de pago"].map((t) => (
              <button
                key={t}
                disabled={chatBusy}
                onClick={() => void sendTestMessage(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <form
            className="chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              void sendTestMessage(message);
            }}
          >
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Escribe una consulta de prueba…"
              aria-label="Mensaje de prueba"
              disabled={chatBusy}
            />
            <button
              className="btn primary"
              aria-label="Probar mensaje"
              disabled={!message.trim() || chatBusy}
            >
              <Send size={18} />
            </button>
          </form>
        </>
      );
    if (modal.kind === "channel") {
      if (d.name === "WhatsApp")
        return (
          <>
            <ModalHeader
              title="Conectar WhatsApp"
              sub={store?.name || "Selecciona una tienda"}
            />
            {store ? (
              <WhatsAppSetup
                storeId={store.id}
                storeName={store.name}
                onSaved={(channels) => setWhatsappChannels(channels)}
                onNotice={setNotice}
              />
            ) : (
              <div className="detail-body">
                <p>
                  Selecciona primero la tienda que utilizará este número de
                  WhatsApp.
                </p>
                <button
                  className="btn secondary"
                  onClick={() => {
                    setModal(null);
                    go("stores");
                  }}
                >
                  Ver tiendas
                </button>
              </div>
            )}
          </>
        );
      if (d.name === "Chat web") {
        const current = store
          ? webChats.find((item) => item.storeId === store.id)
          : undefined;
        const link = current
          ? `${window.location.origin}/chat/${current.slug}`
          : "";
        return (
          <>
            <ModalHeader
              title="Chat web público"
              sub={store?.name || "Selecciona una tienda"}
            />
            <div className="detail-body">
              <span className={"channel-icon " + d.color}>
                <Globe size={26} />
              </span>
              {!store ? (
                <>
                  <h3>Elige una tienda</h3>
                  <p>
                    Cada tienda utiliza un enlace distinto. Selecciona una desde
                    el menú lateral y vuelve a esta configuración.
                  </p>
                  <button
                    className="btn secondary"
                    onClick={() => {
                      setModal(null);
                      go("stores");
                    }}
                  >
                    Ver tiendas
                  </button>
                </>
              ) : (
                <>
                  <h3>
                    {current?.enabled
                      ? "Chat activo"
                      : "Prepara el enlace de esta tienda"}
                  </h3>
                  <p>
                    {current?.enabled
                      ? "Cualquier persona con este enlace puede conversar con tu vendedor. Los mensajes aparecen en la bandeja del equipo."
                      : "Al activarlo se creará un enlace público para compradores y se conectará con la bandeja de conversaciones."}
                  </p>
                  {current && (
                    <div className="public-link">
                      <input readOnly value={link} />
                      <button
                        className="btn secondary"
                        onClick={() => {
                          void navigator.clipboard.writeText(link);
                          setNotice("Enlace copiado");
                        }}
                      >
                        Copiar
                      </button>
                      <a
                        className="btn secondary"
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir
                      </a>
                    </div>
                  )}
                  <div className="inline-note">
                    <ShieldCheck size={16} />
                    Si el motor de IA no tiene clave o necesita ayuda, la
                    consulta queda asignada al equipo.
                  </div>
                  <button
                    className={
                      "btn " + (current?.enabled ? "danger" : "primary")
                    }
                    disabled={busy}
                    onClick={() =>
                      void toggleWebChat(store.id, !current?.enabled)
                    }
                  >
                    {busy
                      ? "Guardando…"
                      : current?.enabled
                        ? "Pausar chat público"
                        : "Activar chat público"}
                  </button>
                </>
              )}
            </div>
          </>
        );
      }
      if (!store)
        return (
          <>
            <ModalHeader
              title={`Preparar ${d.name}`}
              sub="Conexión por tienda"
            />
            <div className="detail-body">
              <p>
                Selecciona una tienda para revisar los requisitos de este canal.
              </p>
              <button className="btn secondary" onClick={() => setModal(null)}>
                Entendido
              </button>
            </div>
          </>
        );
      return (
        <>
          <ModalHeader title={`Preparar ${d.name}`} sub={store.name} />
          <div className="detail-body">
            <span className={"channel-icon " + d.color}>
              <Link2 size={26} />
            </span>
            <h3>La integración está pendiente</h3>
            <p>{d.needs}</p>
            <div className="inline-note">
              Esta pantalla explica los requisitos. No inicia sesión en
              servicios externos ni crea una conexión.
            </div>
            <button className="btn secondary" onClick={() => setModal(null)}>
              Entendido
            </button>
          </div>
        </>
      );
    }
    if (modal.kind === "integration")
      return (
        <>
          <ModalHeader title={d.name} sub="Estado de la integración" />
          <div className="detail-body">
            <p>{d.desc}</p>
            <p>
              {d.provider
                ? aiProviders[d.provider as ProviderKey]?.configured
                  ? `La clave está configurada y Nexo usará ${aiProviders[d.provider as ProviderKey]?.model}.`
                  : `La conexión está preparada. Falta guardar ${d.provider === "gemini" ? "GEMINI_API_KEY" : d.provider === "anthropic" ? "ANTHROPIC_API_KEY" : "NEXO_OPENAI_API_KEY"} como secreto del servidor.`
                : "Este módulo se conectará después de preparar sus credenciales y flujo de trabajo."}
            </p>
            <div className="inline-note">
              No introduzcas claves privadas en notas, prompts o campos del
              vendedor. Las credenciales se guardan únicamente como secretos del
              servidor.
            </div>
            <button className="btn secondary" onClick={() => setModal(null)}>
              Entendido
            </button>
          </div>
        </>
      );
    return (
      <>
        <ModalHeader
          title={
            {
              store: d.id
                ? "Editar tienda"
                : "Una nueva tienda, nuevas posibilidades",
              product: d.id ? "Editar producto" : "Añadir producto",
              contact: d.id ? "Ficha del cliente" : "Nuevo cliente",
              order: "Registrar pedido",
              faq: "Pregunta frecuente",
              rule: "Regla del vendedor",
              promotion: "Promoción",
            }[modal.kind] || "Editar"
          }
          sub={
            modal.kind === "store"
              ? "Su propio catálogo, clientes y vendedor."
              : store?.name || ""
          }
        />
        <form onSubmit={handleSave} className="edit-form">
          {modal.kind === "store" && (
            <>
              <Field
                label="Nombre de la tienda"
                name="name"
                required
                maxLength={80}
                defaultValue={d.name}
                placeholder="Ej. Mi nueva marca"
              />
              <Field
                label="Categoría"
                name="category"
                required
                maxLength={80}
                defaultValue={d.category}
                placeholder="Ej. Moda y accesorios"
              />
              <label>
                Color de tu espacio
                <select name="color" defaultValue={d.color || "plum"}>
                  <option value="plum">Ciruela</option>
                  <option value="green">Salvia</option>
                  <option value="blue">Azul</option>
                  <option value="orange">Terracota</option>
                </select>
              </label>
              <div className="inline-note">
                <Layers size={16} />
                Los datos se guardan por separado de tus otras tiendas.
              </div>
            </>
          )}
          {modal.kind === "product" && (
            <>
              <Field
                label="Nombre"
                name="name"
                required
                defaultValue={d.name}
                maxLength={120}
              />
              <div className="form-grid">
                <Field
                  label="SKU"
                  name="sku"
                  defaultValue={d.sku}
                  maxLength={60}
                />
                <Field
                  label="Categoría"
                  name="category"
                  defaultValue={d.category}
                  maxLength={80}
                />
                <Field
                  label="Precio en soles (S/)"
                  name="price"
                  required
                  type="number"
                  min="0"
                  max="10000000"
                  step="0.01"
                  defaultValue={d.price ?? 0}
                />
                <Field
                  label="Stock disponible"
                  name="stock"
                  required
                  type="number"
                  min="0"
                  max="10000000"
                  step="1"
                  defaultValue={d.stock ?? 0}
                />
              </div>
              <label>
                Descripción general
                <textarea
                  name="description"
                  maxLength={2000}
                  defaultValue={d.description}
                  rows={3}
                  placeholder="Qué es el producto y para qué sirve…"
                />
              </label>
              <label>
                Características y especificaciones
                <textarea
                  name="features"
                  maxLength={3000}
                  defaultValue={d.features || ""}
                  rows={3}
                  placeholder="Materiales, medidas, contenido, duración, compatibilidad…"
                />
              </label>
              <label>
                Beneficios para el cliente
                <textarea
                  name="benefits"
                  maxLength={3000}
                  defaultValue={d.benefits || ""}
                  rows={3}
                  placeholder="Qué necesidad resuelve o qué resultado aporta…"
                />
              </label>
              <div className="form-grid">
                <label>
                  Ideal para
                  <textarea
                    name="idealFor"
                    maxLength={2000}
                    defaultValue={d.idealFor || ""}
                    rows={3}
                    placeholder="Tipo de cliente, ocasión o uso…"
                  />
                </label>
                <label>
                  Variantes disponibles
                  <textarea
                    name="variants"
                    maxLength={2000}
                    defaultValue={d.variants || ""}
                    rows={3}
                    placeholder="Tallas, colores, presentaciones…"
                  />
                </label>
              </div>
              <label>
                Argumentos comerciales
                <textarea
                  name="salesNotes"
                  maxLength={3000}
                  defaultValue={d.salesNotes || ""}
                  rows={3}
                  placeholder="Diferenciadores, comparaciones válidas y objeciones frecuentes…"
                />
              </label>
              <div className="inline-note">
                <Bot size={16} />
                El vendedor usará estos datos para recomendar el producto sin
                inventar características.
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={d.active ?? true}
                />
                Producto activo en el catálogo
              </label>
            </>
          )}
          {modal.kind === "contact" && (
            <>
              <Field
                label="Nombre completo"
                name="name"
                required
                maxLength={120}
                defaultValue={d.name}
              />
              <div className="form-grid">
                <Field
                  label="Teléfono"
                  name="phone"
                  type="tel"
                  maxLength={30}
                  defaultValue={d.phone}
                  placeholder="+51…"
                />
                <Field
                  label="Email"
                  name="email"
                  type="email"
                  defaultValue={d.email}
                />
              </div>
              <label>
                Etapa
                <select name="stage" defaultValue={d.stage || "Nuevo"}>
                  {["Nuevo", "En conversación", "Cliente", "Inactivo"].map(
                    (v) => (
                      <option key={v}>{v}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Notas
                <textarea
                  name="notes"
                  maxLength={2000}
                  defaultValue={d.notes}
                  rows={3}
                />
              </label>
            </>
          )}
          {["faq", "rule", "promotion"].includes(modal.kind) && (
            <>
              <Field
                label={modal.kind === "faq" ? "Pregunta" : "Nombre"}
                name="title"
                required
                maxLength={200}
                defaultValue={d.title}
              />
              <label>
                {modal.kind === "faq" ? "Respuesta" : "Contenido"}
                <textarea
                  name="content"
                  required
                  maxLength={4000}
                  defaultValue={d.content}
                  rows={5}
                />
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={d.active ?? true}
                />
                Activo
              </label>
              {modal.kind === "promotion" && (
                <div className="inline-note">
                  Referencia informativa. No modifica precios ni aplica
                  descuentos a los pedidos.
                </div>
              )}
            </>
          )}
          {modal.kind === "order" && <OrderFields store={store!} />}
          <div className="modal-actions">
            <button
              type="button"
              className="btn secondary"
              onClick={() => setModal(null)}
            >
              Cancelar
            </button>
            <button
              className="btn primary"
              disabled={
                busy ||
                (modal.kind === "order" &&
                  (!store?.contacts.length ||
                    !store?.products.some((p) => p.active && p.stock > 0)))
              }
            >
              {busy
                ? "Guardando…"
                : modal.kind === "order"
                  ? "Registrar y reservar stock"
                  : "Guardar"}
            </button>
          </div>
        </form>
      </>
    );
  }
  function ModalHeader({ title, sub }: { title: string; sub: string }) {
    return (
      <div className="modal-header">
        <div>
          <h2>{title}</h2>
          <p>{sub}</p>
        </div>
        <button
          className="icon-button"
          type="button"
          onClick={() => setModal(null)}
          aria-label="Cerrar"
        >
          <X size={20} />
        </button>
      </div>
    );
  }
  const titles = {
    overview,
    stores: storesPage,
    dashboard,
    products: productsPage,
    contacts: contactsPage,
    orders: ordersPage,
    agent: agentPage,
    library: libraryPage,
    channels: channelsPage,
    conversations: conversationsPage,
    promotions: () =>
      storeRequired(() => entryList("promotion", store!.promotions)),
    integrations: integrationsPage,
    metrics: metricsPage,
    ads: adsPage,
    settings: settingsPage,
  };
  return (
    <div
      className={
        "app-shell glass-theme " +
        (navExpanded ? "nav-expanded " : "") +
        (solidMode ? "solid-mode" : "")
      }
    >
      {mobile && (
        <button
          className="mobile-backdrop"
          onClick={() => setMobile(false)}
          aria-label="Cerrar menú"
        />
      )}
      <aside className={"sidebar " + (mobile ? "open" : "")}>
        <a
          href="/"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            setSelected(null);
            go("overview");
          }}
        >
          <span className="brand-mark">n</span>
          <span className="brand-word">nexo</span>
          <span className="brand-caption">VENTAS</span>
        </a>
        <div className="workspace-label">TU ESPACIO DE TRABAJO</div>
        <div className="store-switch-wrap">
          <button
            title={store?.name || "Cambiar de tienda"}
            className="store-switch"
            onClick={() => setStoreDropdown(!storeDropdown)}
            aria-expanded={storeDropdown}
          >
            <span className={"store-avatar mini " + (store?.color || "plum")}>
              {store ? initials(store.name) : <Layers size={17} />}
            </span>
            <span>
              <b>{store?.name || "Todas mis tiendas"}</b>
              <small>
                {store
                  ? "Espacio independiente"
                  : `${allStores.length} tiendas en tu cuenta`}
              </small>
            </span>
            <ChevronDown size={16} />
          </button>
          {storeDropdown && (
            <div className="store-dropdown">
              <button
                onClick={() => {
                  setSelected(null);
                  go("overview");
                  setStoreDropdown(false);
                }}
              >
                <Layers size={15} />
                Todas mis tiendas
              </button>
              {allStores.map((s) => (
                <button key={s.id} onClick={() => openStore(s.id)}>
                  <span className={"color-dot " + s.color} />
                  {s.name}
                  {s.demo && <small>Ejemplo</small>}
                </button>
              ))}
              <button
                className="add"
                onClick={() => {
                  setStoreDropdown(false);
                  requestNewStore();
                }}
              >
                <Plus size={15} />
                Nueva tienda
              </button>
            </div>
          )}
        </div>
        <button
          title="Buscar una sección"
          className="nav-search"
          onClick={() => setMenuOpen(true)}
        >
          <Search size={15} />
          <span className="nav-copy">Ir a una sección</span>
          <kbd>⌘ K</kbd>
        </button>
        <nav>
          <div className="nav-label">GENERAL</div>
          <button
            title="Vista general"
            className={!store && page === "overview" ? "active" : ""}
            onClick={() => {
              setSelected(null);
              go("overview");
            }}
          >
            <LayoutGrid size={18} />
            <span className="nav-copy">Vista general</span>
          </button>
          <button
            title="Mis tiendas"
            className={page === "stores" ? "active" : ""}
            onClick={() => {
              setSelected(null);
              go("stores");
            }}
          >
            <StoreIcon size={18} />
            <span className="nav-copy">Mis tiendas</span>
            <span className="nav-count">{allStores.length}</span>
          </button>
          <div className="nav-label">
            {store ? "GESTIONAR TIENDA" : "GESTIÓN COMERCIAL"}
          </div>
          {nav
            .filter(
              (n) =>
                store ||
                ![
                  "dashboard",
                  "products",
                  "promotions",
                  "agent",
                  "library",
                  "contacts",
                ].includes(n.id),
            )
            .map((n) => (
              <button
                title={n.name}
                key={n.id}
                className={page === n.id ? "active" : ""}
                onClick={() => go(n.id as Page)}
              >
                <n.icon size={18} />
                <span className="nav-copy">{n.name}</span>
                {n.id === "channels" && <span className="nav-dot" />}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            title="Configuración"
            className={page === "settings" ? "active" : ""}
            onClick={() => go("settings")}
          >
            <Settings size={18} />
            <span className="nav-copy">Configuración</span>
          </button>
          <button
            title="Guía de inicio"
            onClick={() => setModal({ kind: "help" })}
          >
            <LifeBuoy size={18} />
            <span className="nav-copy">Guía de inicio</span>
          </button>
          <button
            title={
              solidMode ? "Activar transparencias" : "Reducir transparencias"
            }
            onClick={toggleSurface}
          >
            <Sparkles size={18} />
            <span className="nav-copy">
              {solidMode ? "Modo cristal" : "Mayor contraste"}
            </span>
          </button>
          <div className="profile">
            <span className="profile-avatar">{initials(userName)}</span>
            <div>
              <b>{userName}</b>
              <small>Miembro del espacio</small>
            </div>
            <ShieldCheck size={15} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button desktop-nav-toggle"
              title={navExpanded ? "Contraer menú" : "Expandir menú"}
              onClick={() => setNavExpanded(!navExpanded)}
            >
              <Menu size={18} />
            </button>
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobile(true)}
              aria-label="Abrir menú"
            >
              <Menu size={20} />
            </button>
            <span>{store?.name || "Mi espacio"}</span>
            <ChevronRight size={13} />
            <b>{names[page]}</b>
          </div>
          <div className="topbar-actions">
            <span className="private-label">
              <ShieldCheck size={14} />
              Espacio privado
            </span>
            <button
              className="icon-button"
              title="Actualizar datos"
              disabled={loading || busy}
              onClick={load}
            >
              <RefreshCw size={17} />
            </button>
            <button className="btn small-btn secondary" onClick={exportData}>
              <Download size={14} />
              <span>Exportar</span>
            </button>
            <span className="profile-avatar small-avatar">
              {initials(userName)}
            </span>
          </div>
        </header>
        <main>
          <div className="version-banner">
            <span>
              <i />
              Versión inicial <span className="banner-separator">/</span>{" "}
              Gestión disponible · IA múltiple · Biblioteca de ventas
            </span>
            <button onClick={() => go("settings")}>
              Ver estado <ArrowUpRight size={13} />
            </button>
          </div>
          <div
            className={
              "workspace-layout " +
              (["overview", "dashboard"].includes(page) ? "with-rail" : "")
            }
          >
            <div className="workspace-body">
              {loading ? (
                <div className="loading">
                  <span className="spinner" />
                  Cargando tus tiendas…
                </div>
              ) : failure ? (
                <Empty
                  icon={TriangleAlert}
                  title="No pudimos cargar tu espacio"
                  body={failure}
                  action={load}
                  label="Volver a intentar"
                />
              ) : (
                titles[page]()
              )}
            </div>
            {!loading &&
              !failure &&
              ["overview", "dashboard"].includes(page) && (
                <OperationsRail
                  name={userName}
                  stores={allStores.length}
                  products={productCount}
                  orders={allOrders}
                  onOrder={(o) => setModal({ kind: "orderDetail", data: o })}
                  onCreate={() => requestNewStore()}
                  onStores={() => {
                    setSelected(null);
                    go("stores");
                  }}
                />
              )}
          </div>
          <footer>
            Nexo · Tu negocio, en un solo lugar.
            <span>
              <a
                href="https://unsplash.com/photos/uF8WQrocMSE"
                target="_blank"
                rel="noreferrer"
              >
                Fondo: EZcurtain Life / Unsplash
              </a>
            </span>
          </footer>
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {notice}
          <button onClick={() => setNotice("")} aria-label="Cerrar aviso">
            <X size={15} />
          </button>
        </div>
      )}
      {modal && (
        <ModalShell onClose={() => setModal(null)}>
          {modal.kind === "help" ? (
            <>
              <ModalHeader
                title="Empieza con Nexo"
                sub="Tu centro privado para varias tiendas"
              />
              <div className="detail-body">
                <ol className="help-list">
                  <li>Crea una tienda para cada marca.</li>
                  <li>Añade sus productos con precio y stock.</li>
                  <li>Registra clientes y crea pedidos.</li>
                  <li>Configura el vendedor y prueba respuestas.</li>
                  <li>Revisa los requisitos antes de conectar canales.</li>
                </ol>
                <div className="inline-note">
                  Los pedidos se registran manualmente. Nexo no realiza cobros.
                  WhatsApp envía mensajes cuando la tienda tiene una conexión
                  activa. Todas las tiendas usan soles (PEN).
                </div>
                <button
                  className="btn primary"
                  onClick={() => {
                    setModal(null);
                    go("stores");
                  }}
                >
                  Ver mis tiendas <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : (
            ModalContent()
          )}
        </ModalShell>
      )}
      {menuOpen && (
        <ModalShell onClose={() => setMenuOpen(false)}>
          <div className="modal-header">
            <h2>Ir a una sección</h2>
            <button
              className="icon-button"
              onClick={() => setMenuOpen(false)}
              aria-label="Cerrar"
            >
              <X size={20} />
            </button>
          </div>
          <div className="command-list">
            {Object.entries(names)
              .filter(
                ([v]) =>
                  store ||
                  ![
                    "dashboard",
                    "products",
                    "contacts",
                    "agent",
                    "library",
                    "promotions",
                  ].includes(v),
              )
              .map(([v, n]) => (
                <button key={v} onClick={() => go(v as Page)}>
                  {n}
                  <ArrowRight size={16} />
                </button>
              ))}
          </div>
        </ModalShell>
      )}
    </div>
  );
}
function Field({ label, ...props }: any) {
  return (
    <label>
      {label}
      <input {...props} />
    </label>
  );
}
type AdsOverview = {
  summary: {
    netRevenue: number;
    contributionAfterAds: number;
    paidSales: number;
    cpaPaidSale: number | null;
    roasCollected: number | null;
    alert: string;
    campaignsWithAlerts: number;
  };
  campaigns: Array<{
    id: string;
    name: string;
    status: string;
    source: string;
    profit: {
      contributionAfterAds: number;
      paidSales: number;
      cpaPaidSale: number | null;
      roasCollected: number | null;
    };
  }>;
  meta: {
    configured: boolean;
    status: string;
    lastSyncAt: string | null;
    lastError?: string | null;
  };
};
function AdsIntelligencePanel({
  store,
  onNotice,
}: {
  store: Store | null;
  onNotice: (value: string) => void;
}) {
  const [data, setData] = useState<AdsOverview | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10),
    isCasa = Boolean(store && /casa\s*mavela/i.test(store.name));
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (store) q.set("storeId", store.id);
      const r = await fetch("/api/ads-intelligence?" + q, {
          cache: "no-store",
        }),
        d: any = await r.json();
      if (!r.ok) throw new Error(d.error || "No se pudo cargar Publicidad.");
      setData(d);
    } catch (e) {
      onNotice((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [store, onNotice]);
  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);
  const send = async (action: string, payload: any, notice: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      const r = await fetch("/api/ads-intelligence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, payload }),
        }),
        d: any = await r.json();
      if (!r.ok) throw new Error(d.error || "No se pudo guardar.");
      onNotice(notice);
      await load();
      return true;
    } catch (e) {
      onNotice((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const num = (v: FormDataEntryValue | null) => Number(v || 0),
    s = data?.summary;
  return (
    <>
      <HeadingBlock
        title="Publicidad que sí se puede medir"
        body={
          store
            ? `Rentabilidad de ${store.name}: inversión, ventas cobradas y costos reales.`
            : "Resumen por tienda. Elige una tienda para registrar costos y cierres."
        }
      />
      <div className="inline-note">
        <Megaphone size={17} />
        {data?.meta.configured
          ? "Meta se usa únicamente para lectura. Este módulo nunca pausa ni activa campañas."
          : "Modo manual: puedes empezar con costos y cierres sin conectar Meta."}
      </div>
      {loading ? (
        <div className="loading">
          <span className="spinner" />
          Cargando rentabilidad…
        </div>
      ) : (
        <>
          <div className="stats-grid">
            {[
              ["Ventas cobradas", String(s?.paidSales || 0), Wallet, "green"],
              [
                "CPA por venta",
                s?.cpaPaidSale === null || s?.cpaPaidSale === undefined
                  ? "—"
                  : money(s.cpaPaidSale),
                SlidersHorizontal,
                "plum",
              ],
              [
                "ROAS cobrado",
                s?.roasCollected === null || s?.roasCollected === undefined
                  ? "—"
                  : s.roasCollected.toFixed(2) + "x",
                Sparkles,
                "blue",
              ],
              [
                "Contribución",
                money(s?.contributionAfterAds || 0),
                Megaphone,
                "orange",
              ],
            ].map(([label, value, Icon, tone]: any) => (
              <div className="stat" key={label}>
                <div className="stat-label">
                  {label}
                  <span className={"icon-tile " + tone}>
                    <Icon size={16} />
                  </span>
                </div>
                <strong>{value}</strong>
                <small>Solo datos registrados y cobrados</small>
              </div>
            ))}
          </div>
          <div className="two-column">
            <div className="panel">
              <div className="panel-title">
                <div>
                  <h3>Estado financiero</h3>
                  <p>No mezcla pedidos pendientes con ventas cobradas.</p>
                </div>
                <Badge tone={s?.alert === "HEALTHY" ? "green" : "orange"}>
                  {s?.alert === "INSUFFICIENT_DATA"
                    ? "Datos insuficientes"
                    : s?.alert || "Sin datos"}
                </Badge>
              </div>
              <div className="readiness">
                <div>
                  <span>Ingreso neto</span>
                  <b>{money(s?.netRevenue || 0)}</b>
                </div>
                <div>
                  <span>Campañas a revisar</span>
                  <b>{s?.campaignsWithAlerts || 0}</b>
                </div>
              </div>
              <div className="inline-note orange">
                <TriangleAlert size={16} />
                Si aún no cerraste el día, Nexo no inventa cero ventas.
              </div>
            </div>
            <div className="panel">
              <div className="panel-title">
                <div>
                  <h3>Meta Marketing API</h3>
                  <p>
                    {data?.meta.lastSyncAt
                      ? `Última sincronización: ${new Date(data.meta.lastSyncAt).toLocaleString("es-PE")}`
                      : "Sin métricas sincronizadas aún."}
                  </p>
                </div>
                <Badge
                  tone={data?.meta.status === "connected" ? "green" : "neutral"}
                >
                  {data?.meta.status === "connected" ? "Conectado" : "Manual"}
                </Badge>
              </div>
              {store ? (
                <button
                  className="btn secondary"
                  disabled={busy || !data?.meta.configured}
                  onClick={() =>
                    void send(
                      "meta.sync",
                      { storeId: store.id },
                      "Métricas de Meta sincronizadas",
                    )
                  }
                >
                  <RefreshCw size={16} />
                  {busy ? "Sincronizando…" : "Sincronizar Meta"}
                </button>
              ) : (
                <p className="muted">Selecciona una tienda para sincronizar.</p>
              )}
              {!data?.meta.configured && (
                <small className="muted">
                  El token se configura solo como secreto del servidor, nunca
                  aquí.
                </small>
              )}
            </div>
          </div>
          <div className="panel">
            <div className="panel-title">
              <div>
                <h3>Campañas</h3>
                <p>El gasto no se duplica entre productos vinculados.</p>
              </div>
            </div>
            {data?.campaigns.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Campaña</th>
                      <th>Estado</th>
                      <th>Ventas</th>
                      <th>CPA</th>
                      <th>ROAS</th>
                      <th>Contribución</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.campaigns.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <b>{c.name}</b>
                          <small>
                            {c.source === "meta" ? "Meta" : "Manual"}
                          </small>
                        </td>
                        <td>{c.status}</td>
                        <td>{c.profit.paidSales}</td>
                        <td>
                          {c.profit.cpaPaidSale === null
                            ? "—"
                            : money(c.profit.cpaPaidSale)}
                        </td>
                        <td>
                          {c.profit.roasCollected === null
                            ? "—"
                            : c.profit.roasCollected.toFixed(2) + "x"}
                        </td>
                        <td>{money(c.profit.contributionAfterAds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">Aún no hay campañas registradas.</p>
            )}
            {store && data?.campaigns.length ? (
              <form
                className="toolbar"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (
                    await send(
                      "campaign.product.link",
                      {
                        campaignId: String(f.get("campaignId")),
                        productId: String(f.get("productId")),
                        allocationWeight: f.get("weight")
                          ? num(f.get("weight"))
                          : null,
                        attributionRule: String(f.get("rule") || "manual"),
                      },
                      "Producto vinculado a la campaña",
                    )
                  )
                    e.currentTarget.reset();
                }}
              >
                <label>
                  Vincular producto
                  <select name="productId" required defaultValue="">
                    <option value="" disabled>
                      Producto…
                    </option>
                    {store.products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Campaña
                  <select name="campaignId" required defaultValue="">
                    <option value="" disabled>
                      Campaña…
                    </option>
                    {data.campaigns.map((campaign) => (
                      <option key={campaign.id} value={campaign.id}>
                        {campaign.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Peso de gasto (opcional)
                  <input
                    name="weight"
                    type="number"
                    min="0"
                    max="1"
                    step="0.01"
                    placeholder="Ej. 0.50"
                  />
                </label>
                <label>
                  Regla
                  <select name="rule" defaultValue="manual">
                    <option value="manual">Manual</option>
                    <option value="utm">UTM</option>
                    <option value="code">Código</option>
                    <option value="customer">Cliente</option>
                  </select>
                </label>
                <button className="btn secondary" disabled={busy}>
                  Vincular
                </button>
              </form>
            ) : null}
          </div>
          {store ? (
            <div className="three-column">
              <form
                className="panel settings-content"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (
                    await send(
                      "campaign.save",
                      {
                        storeId: store.id,
                        name: String(f.get("name") || ""),
                        dailyBudget: f.get("budget")
                          ? num(f.get("budget"))
                          : null,
                        currency: "PEN",
                      },
                      "Campaña guardada",
                    )
                  )
                    e.currentTarget.reset();
                }}
              >
                <h3>Campaña manual</h3>
                <Field
                  label="Nombre"
                  name="name"
                  required
                  placeholder="Ej. Tazas Lima"
                />
                <Field
                  label="Presupuesto diario (S/)"
                  name="budget"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={isCasa ? 4 : ""}
                />
                <button className="btn secondary" disabled={busy}>
                  Guardar campaña
                </button>
              </form>
              <form
                className="panel settings-content"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (
                    await send(
                      "cost.save",
                      {
                        storeId: store.id,
                        productId: String(f.get("productId")),
                        effectiveFrom: String(f.get("date")),
                        purchaseCost: num(f.get("purchase")),
                        packagingCost: num(f.get("packaging")),
                        shippingCost: num(f.get("shipping")),
                        paymentFee: 0,
                        extraVariableCost: 0,
                        returnCost: 0,
                        targetCpa: f.get("target")
                          ? num(f.get("target"))
                          : null,
                        notes: "",
                      },
                      "Costo versionado y guardado",
                    )
                  )
                    e.currentTarget.reset();
                }}
              >
                <h3>Costeo por producto</h3>
                <label>
                  Producto
                  <select name="productId" required defaultValue="">
                    <option value="" disabled>
                      Selecciona…
                    </option>
                    {store.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="form-grid">
                  <Field
                    label="Producto"
                    name="purchase"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={isCasa ? 28 : 0}
                  />
                  <Field
                    label="Empaque"
                    name="packaging"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={isCasa ? 2 : 0}
                  />
                  <Field
                    label="Delivery asumido"
                    name="shipping"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={isCasa ? 13 : 0}
                  />
                  <Field
                    label="CPA objetivo"
                    name="target"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={isCasa ? 10 : ""}
                  />
                </div>
                <Field
                  label="Vigente desde"
                  name="date"
                  type="date"
                  required
                  defaultValue={today}
                />
                <button className="btn secondary" disabled={busy}>
                  Guardar costos
                </button>
              </form>
              <form
                className="panel settings-content"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (
                    await send(
                      "daily-close.save",
                      {
                        storeId: store.id,
                        campaignId: String(f.get("campaign") || "") || null,
                        productId: String(f.get("product")),
                        entryDate: String(f.get("date")),
                        units: num(f.get("units")),
                        paidUnits: num(f.get("paid")),
                        canceledUnits: num(f.get("canceled")),
                        unitPrice: num(f.get("price")),
                        collectedRevenue: num(f.get("revenue")),
                        refundAmount: num(f.get("refund")),
                        extraCost: num(f.get("extra")),
                        attributionSource: f.get("campaign")
                          ? "campaign"
                          : "unknown",
                        attributionConfidence: String(
                          f.get("confidence") || "manual",
                        ),
                        notes: String(f.get("notes") || ""),
                      },
                      "Cierre diario registrado",
                    )
                  )
                    e.currentTarget.reset();
                }}
              >
                <h3>Cierre diario</h3>
                <label>
                  Campaña
                  <select name="campaign" defaultValue="">
                    <option value="">Sin atribuir</option>
                    {(data?.campaigns || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Producto
                  <select name="product" required defaultValue="">
                    <option value="" disabled>
                      Selecciona…
                    </option>
                    {store.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="form-grid">
                  <Field
                    label="Unidades"
                    name="units"
                    type="number"
                    min="0"
                    required
                    defaultValue="1"
                  />
                  <Field
                    label="Cobradas"
                    name="paid"
                    type="number"
                    min="0"
                    required
                    defaultValue="1"
                  />
                  <Field
                    label="Canceladas"
                    name="canceled"
                    type="number"
                    min="0"
                    required
                    defaultValue="0"
                  />
                  <Field
                    label="Precio efectivo"
                    name="price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    defaultValue={isCasa ? 63 : ""}
                  />
                  <Field
                    label="Ingreso cobrado"
                    name="revenue"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    defaultValue={isCasa ? 63 : ""}
                  />
                  <Field
                    label="Reembolsos"
                    name="refund"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue="0"
                  />
                  <Field
                    label="Costo extraordinario"
                    name="extra"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue="0"
                  />
                </div>
                <Field
                  label="Fecha Lima"
                  name="date"
                  type="date"
                  required
                  defaultValue={today}
                />
                <label>
                  Confianza de atribución
                  <select name="confidence" defaultValue="manual">
                    <option value="manual">Registro manual</option>
                    <option value="customer">Cliente lo indicó</option>
                    <option value="code">Código de campaña</option>
                    <option value="utm">UTM / enlace</option>
                  </select>
                </label>
                <label>
                  Notas
                  <textarea
                    name="notes"
                    maxLength={2000}
                    rows={2}
                    placeholder="Ej. devolución de delivery o venta tardía"
                  />
                </label>
                <button className="btn primary" disabled={busy}>
                  Registrar cierre
                </button>
              </form>
            </div>
          ) : (
            <div className="inline-note">
              <StoreIcon size={17} />
              Elige una tienda desde el selector para mantener los datos
              separados.
            </div>
          )}
        </>
      )}
    </>
  );
}
function ModalShell({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    function trap(e: KeyboardEvent) {
      if (e.key !== "Tab") return;
      const a = Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a,input:not([disabled]),select,textarea,[tabindex="0"]',
        ) || [],
      );
      const first = a[0],
        last = a[a.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", trap);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", trap);
      before?.focus();
    };
  }, []);
  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Formulario de Nexo"
        tabIndex={-1}
        ref={ref}
      >
        {children}
      </div>
    </div>
  );
}
function WhatsAppSetup({
  storeId,
  storeName,
  onSaved,
  onNotice,
}: {
  storeId: string;
  storeName: string;
  onSaved: (channels: WhatsAppChannel[]) => void;
  onNotice: (value: string) => void;
}) {
  const [channel, setChannel] = useState<WhatsAppChannel>({
    storeId,
    phoneNumberId: "",
    businessAccountId: "",
    displayPhoneNumber: "",
    enabled: false,
  });
  const [credentials, setCredentials] = useState({
    accessToken: false,
    appSecret: false,
    verifyToken: false,
    ready: false,
  });
  const [webhookUrl, setWebhookUrl] = useState("");
  const [diagnostics, setDiagnostics] = useState<WhatsAppDiagnostic[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/whatsapp", { cache: "no-store" })
      .then(async (response) => {
        const data: any = await response.json();
        if (!response.ok)
          throw new Error(data.error || "No se pudo cargar WhatsApp.");
        if (!active) return;
        const current = (data.channels || []).find(
          (item: WhatsAppChannel) => item.storeId === storeId,
        );
        if (current) setChannel(current);
        setCredentials(data.credentials || {});
        setWebhookUrl(data.webhookUrl || "");
        setDiagnostics(data.diagnostics?.recentEvents || []);
      })
      .catch((error) => {
        if (active) onNotice((error as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [storeId, onNotice]);
  async function save(enabled: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...channel, storeId, enabled }),
      });
      const data: any = await response.json();
      if (data.code === "workspace_changed") {
        window.location.reload();
        return;
      }
      if (!response.ok)
        throw new Error(data.error || "No se pudo configurar WhatsApp.");
      if (data.reload) {
        window.location.reload();
        return;
      }
      setChannel((current) => ({ ...current, enabled }));
      onSaved(data.channels || []);
      onNotice(
        enabled
          ? "WhatsApp activado para " + storeName
          : "Configuración de WhatsApp guardada",
      );
    } catch (error) {
      onNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <div className="detail-body">
        <span className="spinner" /> Cargando configuración…
      </div>
    );
  const latestEvent = diagnostics[0];
  return (
    <div className="detail-body">
      <div className="spread">
        <span className="channel-icon green">
          <MessageCircle size={25} />
        </span>
        <Badge tone={channel.enabled ? "green" : "neutral"}>
          {channel.enabled ? "Conectado" : "Pendiente"}
        </Badge>
      </div>
      <div>
        <h3>WhatsApp Business Platform</h3>
        <p>
          Los mensajes de este número se guardarán en la bandeja de {storeName}.
          El vendedor responderá con el motor configurado para esta tienda.
        </p>
      </div>
      <div className="inline-note">
        <ShieldCheck size={16} />
        Las claves privadas se guardan como secretos del servidor y nunca se
        escriben en este formulario.
      </div>
      <div className="readiness">
        <div>
          <span>Token de acceso</span>
          <Badge tone={credentials.accessToken ? "green" : "neutral"}>
            {credentials.accessToken ? "Configurado" : "Pendiente"}
          </Badge>
        </div>
        <div>
          <span>Secreto de la aplicación</span>
          <Badge tone={credentials.appSecret ? "green" : "neutral"}>
            {credentials.appSecret ? "Configurado" : "Pendiente"}
          </Badge>
        </div>
        <div>
          <span>Token de verificación</span>
          <Badge tone={credentials.verifyToken ? "green" : "neutral"}>
            {credentials.verifyToken ? "Configurado" : "Pendiente"}
          </Badge>
        </div>
      </div>
      {webhookUrl && (
        <label>
          URL del webhook
          <div className="public-link">
            <input readOnly value={webhookUrl} />
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                void navigator.clipboard.writeText(webhookUrl);
                onNotice("Webhook copiado");
              }}
            >
              Copiar
            </button>
          </div>
        </label>
      )}
      <div className="form-grid">
        <Field
          label="ID del número de teléfono"
          value={channel.phoneNumberId}
          inputMode="numeric"
          maxLength={30}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            setChannel({ ...channel, phoneNumberId: event.target.value.trim() })
          }
          placeholder="Ej. 123456789012345"
        />
        <Field
          label="ID de la cuenta de WhatsApp Business"
          value={channel.businessAccountId}
          inputMode="numeric"
          maxLength={30}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            setChannel({
              ...channel,
              businessAccountId: event.target.value.trim(),
            })
          }
          placeholder="Obligatorio para recibir mensajes"
        />
      </div>
      <Field
        label="Número visible"
        value={channel.displayPhoneNumber}
        maxLength={30}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          setChannel({ ...channel, displayPhoneNumber: event.target.value })
        }
        placeholder="Ej. +51 999 999 999"
      />
      <div className="inline-note">
        En Meta configura esta URL como webhook, usa el mismo token guardado en{" "}
        <b>WHATSAPP_VERIFY_TOKEN</b> y suscribe el campo <b>messages</b>.
      </div>
      <div className="inline-note">
        <MessageCircle size={16} />
        {latestEvent ? (
          <span>
            <b>Último evento:</b>{" "}
            {latestEvent.status === "processed"
              ? "Procesado"
              : latestEvent.status === "failed"
                ? "Falló"
                : "Procesando"}{" "}
            · {new Date(latestEvent.receivedAt).toLocaleString("es-PE")}
            {latestEvent.error ? ` · ${latestEvent.error}` : ""}
          </span>
        ) : (
          <span>
            <b>Recepción:</b> todavía no hay eventos registrados.
          </span>
        )}
      </div>
      <div className="modal-actions">
        {channel.enabled ? (
          <>
            <button
              type="button"
              className="btn secondary"
              disabled={
                busy ||
                !credentials.ready ||
                !channel.phoneNumberId ||
                !channel.businessAccountId
              }
              onClick={() => void save(true)}
            >
              {busy ? "Conectando…" : "Reconectar Meta"}
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={busy}
              onClick={() => void save(false)}
            >
              Pausar WhatsApp
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn secondary"
              disabled={busy || !channel.phoneNumberId}
              onClick={() => void save(false)}
            >
              {busy ? "Guardando…" : "Guardar sin activar"}
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={
                busy ||
                !credentials.ready ||
                !channel.phoneNumberId ||
                !channel.businessAccountId
              }
              onClick={() => void save(true)}
            >
              Activar WhatsApp
            </button>
          </>
        )}
      </div>
    </div>
  );
}
function KnowledgeLibrary({
  storeId,
  storeName,
  onNotice,
}: {
  storeId: string;
  storeName: string;
  onNotice: (value: string) => void;
}) {
  const [documents, setDocuments] = useState<KnowledgeDocumentSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ storeId });
    fetch("/api/knowledge?" + params.toString(), { cache: "no-store" })
      .then(async (response) => {
        const data: any = await response.json();
        if (!response.ok)
          throw new Error(data.error || "No se pudo cargar la biblioteca.");
        if (active) setDocuments(data.documents || []);
      })
      .catch((error) => {
        if (active) onNotice((error as Error).message);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [storeId, onNotice]);
  async function upload(event: React.FormEvent) {
    event.preventDefault();
    if (!file || !title.trim() || busy) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set("storeId", storeId);
      form.set("title", title.trim());
      form.set("file", file);
      const response = await fetch("/api/knowledge", {
        method: "POST",
        body: form,
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "No se pudo procesar el archivo.");
      setDocuments((current) => [data.document, ...current]);
      setFile(null);
      setTitle("");
      onNotice("Fuente añadida a la biblioteca");
    } catch (error) {
      onNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggle(document: KnowledgeDocumentSummary) {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/knowledge", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: document.id,
          enabled: !document.enabled,
        }),
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "No se pudo actualizar la fuente.");
      setDocuments((current) =>
        current.map((item) =>
          item.id === document.id ? { ...item, enabled: !item.enabled } : item,
        ),
      );
      onNotice(document.enabled ? "Fuente pausada" : "Fuente activada");
    } catch (error) {
      onNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(document: KnowledgeDocumentSummary) {
    if (busy || !confirm(`¿Eliminar «${document.title}» de la biblioteca?`))
      return;
    setBusy(true);
    try {
      const response = await fetch("/api/knowledge", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: document.id }),
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "No se pudo eliminar la fuente.");
      setDocuments((current) =>
        current.filter((item) => item.id !== document.id),
      );
      onNotice("Fuente eliminada");
    } catch (error) {
      onNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const size = (bytes: number) =>
    bytes >= 1_000_000
      ? `${(bytes / 1_000_000).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return (
    <>
      <HeadingBlock
        title="Entrena con tus propios libros"
        body={`Las fuentes de ${storeName} se consultan solo cuando aportan a la conversación. No cambian precios, stock ni reglas.`}
      />
      <div className="knowledge-grid">
        <form className="panel knowledge-upload" onSubmit={upload}>
          <div className="panel-title">
            <div>
              <h3>Añadir una fuente</h3>
              <p>PDF con texto seleccionable, TXT o Markdown.</p>
            </div>
            <span className="icon-tile plum">
              <BookOpen size={20} />
            </span>
          </div>
          <div className="settings-content">
            <label className="file-picker">
              <Upload size={20} />
              <span>
                <b>{file?.name || "Selecciona un libro o guía"}</b>
                <small>Máximo 20 MB. Los PDF escaneados necesitan OCR.</small>
              </span>
              <input
                key={file?.name || "empty"}
                type="file"
                accept="application/pdf,text/plain,text/markdown,.pdf,.txt,.md"
                disabled={busy}
                onChange={(event) => {
                  const selectedFile = event.target.files?.[0] || null;
                  setFile(selectedFile);
                  if (selectedFile && !title)
                    setTitle(selectedFile.name.replace(/\.[^.]+$/, ""));
                }}
              />
            </label>
            <Field
              label="Nombre de la fuente"
              value={title}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                setTitle(event.target.value)
              }
              required
              maxLength={150}
              placeholder="Ej. Técnicas de cierre consultivo"
            />
            <div className="inline-note">
              <ShieldCheck size={16} />
              Nexo extrae fragmentos para buscarlos por relevancia. Gemini no
              recibe el libro completo en cada mensaje.
            </div>
            <button
              className="btn primary"
              disabled={busy || !file || !title.trim()}
            >
              {busy ? "Procesando libro…" : "Añadir a la biblioteca"}
              <Upload size={16} />
            </button>
          </div>
        </form>
        <div className="panel knowledge-list">
          <div className="panel-title">
            <div>
              <h3>Fuentes de esta tienda</h3>
              <p>{documents.length} de 30 documentos.</p>
            </div>
            <Badge
              tone={
                documents.some((item) => item.enabled) ? "green" : "neutral"
              }
            >
              {documents.filter((item) => item.enabled).length} activas
            </Badge>
          </div>
          {!loaded ? (
            <div className="mini-empty">
              <span className="spinner" />
              Cargando biblioteca…
            </div>
          ) : documents.length ? (
            <div>
              {documents.map((document) => (
                <div className="knowledge-row" key={document.id}>
                  <span className="icon-tile plum">
                    <BookOpen size={18} />
                  </span>
                  <div>
                    <a
                      href={document.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {document.title}
                    </a>
                    <small>
                      {document.pageCount
                        ? `${document.pageCount} páginas · `
                        : ""}
                      {document.chunkCount} fragmentos · {size(document.size)}
                    </small>
                  </div>
                  <label
                    className="toggle"
                    title={
                      document.enabled ? "Pausar fuente" : "Activar fuente"
                    }
                  >
                    <input
                      type="checkbox"
                      checked={document.enabled}
                      disabled={busy}
                      onChange={() => void toggle(document)}
                    />
                    <span />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={busy}
                    onClick={() => void remove(document)}
                    aria-label={`Eliminar ${document.title}`}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="mini-empty">
              <BookOpen size={28} />
              <h4>Aún no hay fuentes</h4>
              <p>Sube un libro, manual o guía de ventas para empezar.</p>
            </div>
          )}
        </div>
      </div>
      <div className="inline-note">
        <Sparkles size={17} />
        En cada consulta, Nexo busca fragmentos relacionados con la necesidad u
        objeción del cliente y los combina con el catálogo y el guion de ventas.
      </div>
    </>
  );
}
function HeadingBlock({ title, body }: { title: string; body: string }) {
  return (
    <div className="section-heading">
      <div>
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
    </div>
  );
}
function PaymentAttachments({
  storeId,
  orderId,
  payments,
  onNotice,
}: {
  storeId: string;
  orderId: string;
  payments: Array<{
    id: string;
    amount: number;
    method: string;
    createdAt: string;
  }>;
  onNotice: (value: string) => void;
}) {
  const [attachments, setAttachments] = useState<PaymentAttachment[]>([]);
  const [paymentId, setPaymentId] = useState(payments[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ storeId, orderId });
    fetch("/api/payment-attachments?" + params.toString(), {
      cache: "no-store",
    })
      .then(async (response) => {
        const data: any = await response.json();
        if (!response.ok)
          throw new Error(
            data.error || "No se pudieron cargar los comprobantes.",
          );
        if (active) setAttachments(data.attachments || []);
      })
      .catch((error) => {
        if (active) onNotice((error as Error).message);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [storeId, orderId, onNotice]);
  async function upload(file?: File) {
    if (!file || !paymentId || busy) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set("storeId", storeId);
      form.set("orderId", orderId);
      form.set("paymentId", paymentId);
      form.set("file", file);
      const response = await fetch("/api/payment-attachments", {
        method: "POST",
        body: form,
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "No se pudo adjuntar el comprobante.");
      setAttachments((current) => [data.attachment, ...current]);
      onNotice("Comprobante adjuntado");
    } catch (error) {
      onNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(attachmentId: string) {
    if (busy || !confirm("¿Eliminar este comprobante?")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/payment-attachments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attachmentId }),
      });
      const data: any = await response.json();
      if (!response.ok)
        throw new Error(data.error || "No se pudo eliminar el comprobante.");
      setAttachments((current) =>
        current.filter((item) => item.id !== attachmentId),
      );
      onNotice("Comprobante eliminado");
    } catch (error) {
      onNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const paymentLabel = (id: string) => {
    const payment = payments.find((item) => item.id === id);
    return payment
      ? `${money(payment.amount)} · ${payment.method} · ${date(payment.createdAt)}`
      : "Pago";
  };
  return (
    <div className="payment-attachments">
      <div className="payment-attachment-heading">
        <div>
          <b>Comprobantes adjuntos</b>
          <small>
            Sirven como respaldo; no verifican el pago automáticamente.
          </small>
        </div>
        <Badge tone={attachments.length ? "green" : "neutral"}>
          {attachments.length || "Ninguno"}
        </Badge>
      </div>
      {attachments.length ? (
        <div className="attachment-list">
          {attachments.map((item) => (
            <div className="attachment-row" key={item.id}>
              <span className="icon-tile plum">
                <Link2 size={15} />
              </span>
              <div>
                <a href={item.downloadUrl} target="_blank" rel="noreferrer">
                  {item.fileName}
                </a>
                <small>
                  {paymentLabel(item.paymentId)} ·{" "}
                  {(item.size / 1024).toFixed(0)} KB
                </small>
              </div>
              <button
                type="button"
                className="icon-button"
                disabled={busy}
                aria-label="Eliminar comprobante"
                onClick={() => void remove(item.id)}
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      ) : loaded ? (
        <p className="muted small">Aún no hay comprobantes adjuntos.</p>
      ) : (
        <p className="muted small">Cargando comprobantes…</p>
      )}
      <div className="attachment-upload">
        <label>
          Pago relacionado
          <select
            value={paymentId}
            disabled={busy}
            onChange={(event) => setPaymentId(event.target.value)}
          >
            {payments.map((payment) => (
              <option key={payment.id} value={payment.id}>
                {paymentLabel(payment.id)}
              </option>
            ))}
          </select>
        </label>
        <label className="file-picker compact">
          <Upload size={17} />
          <span>
            <b>{busy ? "Subiendo…" : "Adjuntar comprobante"}</b>
            <small>JPG, PNG, WebP o PDF · máximo 5 MB</small>
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.currentTarget.value = "";
              void upload(file);
            }}
          />
        </label>
      </div>
    </div>
  );
}
function ImportBackup({
  busy,
  onRestore,
}: {
  busy: boolean;
  onRestore: (backup: unknown) => Promise<void>;
}) {
  const [backup, setBackup] = useState<unknown>(null);
  const [summary, setSummary] = useState<{
    file: string;
    stores: number;
    products: number;
    contacts: number;
    orders: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  async function choose(file?: File) {
    setBackup(null);
    setSummary(null);
    setConfirmation("");
    setError("");
    if (!file) return;
    if (file.size > 5000000) {
      setError("El archivo supera el tamaño permitido de 5 MB.");
      return;
    }
    try {
      const parsed = JSON.parse(await file.text()) as any;
      if (
        !parsed ||
        typeof parsed !== "object" ||
        !Array.isArray(parsed.stores)
      )
        throw new Error();
      const stores = parsed.stores as any[];
      setBackup(parsed);
      setSummary({
        file: file.name,
        stores: stores.length,
        products: stores.reduce(
          (sum, item) =>
            sum + (Array.isArray(item?.products) ? item.products.length : 0),
          0,
        ),
        contacts: stores.reduce(
          (sum, item) =>
            sum + (Array.isArray(item?.contacts) ? item.contacts.length : 0),
          0,
        ),
        orders: stores.reduce(
          (sum, item) =>
            sum + (Array.isArray(item?.orders) ? item.orders.length : 0),
          0,
        ),
      });
    } catch {
      setError("No se pudo leer un respaldo JSON de Nexo.");
    }
  }
  return (
    <div className="import-backup">
      <div className="inline-note">
        <ShieldCheck size={17} />
        El servidor revisará tiendas, pedidos, pagos y referencias antes de
        guardar. Si encuentra un error, no reemplazará ningún dato.
      </div>
      <label className="file-picker">
        <Upload size={20} />
        <span>
          <b>Selecciona el archivo JSON</b>
          <small>Usa un archivo descargado desde Exportar datos.</small>
        </span>
        <input
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={(event) => void choose(event.target.files?.[0])}
        />
      </label>
      {error && (
        <div className="import-error" role="alert">
          {error}
        </div>
      )}
      {summary && (
        <>
          <div className="backup-preview">
            <div>
              <span>Archivo</span>
              <b>{summary.file}</b>
            </div>
            <div>
              <span>Tiendas</span>
              <b>{summary.stores}</b>
            </div>
            <div>
              <span>Productos</span>
              <b>{summary.products}</b>
            </div>
            <div>
              <span>Clientes</span>
              <b>{summary.contacts}</b>
            </div>
            <div>
              <span>Pedidos</span>
              <b>{summary.orders}</b>
            </div>
          </div>
          <div className="import-warning">
            <TriangleAlert size={18} />
            <p>
              Esta restauración reemplazará todas las tiendas actuales para
              todas las personas del equipo. Descarga primero una copia si
              necesitas conservarlas.
            </p>
          </div>
          <label className="confirm-restore">
            Escribe <b>RESTAURAR</b> para confirmar
            <input
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
            />
          </label>
          <button
            className="btn danger"
            disabled={busy || confirmation !== "RESTAURAR"}
            onClick={() => void onRestore(backup)}
          >
            {busy ? "Restaurando…" : "Reemplazar y restaurar"}
          </button>
        </>
      )}
    </div>
  );
}
function AgentForm({
  store,
  tab,
  busy,
  providers,
  onSave,
}: {
  store: Store;
  tab: string;
  busy: boolean;
  providers: Partial<Record<ProviderKey, ProviderStatus>>;
  onSave: (a: Agent) => Promise<void>;
}) {
  const a = store.agent;
  return (
    <form
      className="panel agent-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget).entries());
        await onSave({ ...a, ...f } as Agent);
      }}
    >
      <div className="panel-title">
        <div>
          <h3>
            {tab === "motor"
              ? "El cerebro de esta tienda"
              : tab === "personalidad"
                ? "El estilo de tu vendedor"
                : tab === "negocio"
                  ? "Lo que debe saber de tu negocio"
                  : tab === "ventas"
                    ? "Cómo acompaña y cierra la venta"
                    : "Envíos y pagos claros"}
          </h3>
          <p>Esta configuración pertenece únicamente a {store.name}.</p>
        </div>
        <span className="icon-tile plum">
          <Bot size={20} />
        </span>
      </div>
      <div className="settings-content">
        {tab === "motor" && (
          <>
            <label>
              Proveedor de inteligencia artificial
              <select name="provider" defaultValue={a.provider || "gemini"}>
                {(["gemini", "anthropic", "openai"] as ProviderKey[]).map(
                  (v) => (
                    <option key={v} value={v}>
                      {providerLabels[v]} ·{" "}
                      {providers[v]?.configured
                        ? "conectado"
                        : "requiere clave"}
                    </option>
                  ),
                )}
              </select>
            </label>
            <div className="inline-note">
              <ShieldCheck size={16} />
              Cambiar el motor no mezcla datos entre tiendas. Los tres reciben
              únicamente catálogo activo, preguntas frecuentes, reglas e
              historial breve de la prueba.
            </div>
            <p>
              Las claves se guardan como secretos del servidor. Nexo nunca las
              guarda dentro de la tienda ni las muestra a los administradores.
            </p>
          </>
        )}
        {tab === "personalidad" && (
          <>
            <div className="form-grid">
              <Field
                label="Nombre del vendedor"
                name="name"
                required
                maxLength={80}
                defaultValue={a.name}
              />
              <label>
                Tono de comunicación
                <select name="tone" defaultValue={a.tone}>
                  {["Cercano", "Profesional", "Entusiasta"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Mensaje de bienvenida
              <textarea
                name="greeting"
                defaultValue={a.greeting}
                maxLength={1000}
                rows={3}
              />
            </label>
            <label>
              Instrucciones de atención
              <textarea
                name="instructions"
                defaultValue={a.instructions}
                maxLength={8000}
                rows={5}
              />
            </label>
          </>
        )}
        {tab === "negocio" && (
          <label>
            Descripción del negocio
            <textarea
              name="description"
              defaultValue={a.description}
              maxLength={4000}
              rows={8}
              placeholder="Qué vendes, a quién ayudas y qué diferencia a tu marca…"
            />
          </label>
        )}
        {tab === "ventas" && (
          <>
            <label>
              Objetivo comercial
              <textarea
                name="salesObjective"
                defaultValue={a.salesObjective}
                maxLength={2000}
                rows={3}
              />
            </label>
            <label>
              Preguntas para entender la necesidad
              <textarea
                name="qualificationQuestions"
                defaultValue={a.qualificationQuestions}
                maxLength={4000}
                rows={4}
              />
            </label>
            <label>
              Manejo de objeciones
              <textarea
                name="objectionHandling"
                defaultValue={a.objectionHandling}
                maxLength={4000}
                rows={4}
              />
            </label>
            <label>
              Instrucciones para cerrar la venta
              <textarea
                name="closingInstructions"
                defaultValue={a.closingInstructions}
                maxLength={4000}
                rows={4}
              />
            </label>
            <div className="inline-note">
              <ShieldCheck size={16} />
              El vendedor ofrece opciones con datos reales y pide intervención
              del equipo para registrar el pedido o confirmar excepciones.
            </div>
          </>
        )}
        {tab === "politicas" && (
          <>
            <label>
              Envíos y plazos
              <textarea
                name="shipping"
                maxLength={3000}
                defaultValue={a.shipping}
                rows={3}
                placeholder="Cobertura, costos y tiempos de entrega…"
              />
            </label>
            <label>
              Métodos de pago
              <textarea
                name="payments"
                maxLength={3000}
                defaultValue={a.payments}
                rows={3}
                placeholder="Métodos aceptados e indicaciones para confirmar el pago…"
              />
            </label>
          </>
        )}
        <div className="form-actions">
          <span className="muted small">
            <ShieldCheck size={14} /> Configuración privada de tu tienda
          </span>
          <button className="btn primary" disabled={busy}>
            {busy ? "Guardando…" : "Guardar cambios"}
            <Check size={16} />
          </button>
        </div>
      </div>
    </form>
  );
}
function OrderFields({ store }: { store: Store }) {
  const [count, setCount] = useState(1);
  const [values, setValues] = useState<
    Record<number, { id: string; q: number }>
  >({});
  const available = store.products.filter((p) => p.active && p.stock > 0);
  const total = Object.values(values).reduce(
    (a, v) => a + (store.products.find((p) => p.id === v.id)?.price || 0) * v.q,
    0,
  );
  return (
    <>
      <div className="inline-note">
        Elige la zona de entrega. Después registra manualmente cada pago
        verificado; Nexo mostrará el saldo y la etiqueta de pago pendiente,
        parcial o completado.
      </div>
      <div className="inline-note">
        El envío está incluido en el precio. Provincias se coordinan por Shalom
        y el motorizado cubre todo Lima.
      </div>
      <div className="inline-note">
        Al guardar se descuenta el stock. No se realizará un cobro ni se enviará
        una confirmación al cliente.
      </div>
      {!store.contacts.length || !available.length ? (
        <div className="inline-note orange">
          Primero añade al menos un cliente y un producto activo con stock.
        </div>
      ) : null}
      <label>
        Cliente
        <select name="contactId" required defaultValue="">
          <option value="" disabled>
            Selecciona un cliente
          </option>
          {store.contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <div className="order-products">
        <b>Productos</b>
        {Array.from({ length: count }, (_, i) => (
          <div className="order-product-row" key={i}>
            <select
              data-product={i}
              aria-label={"Producto " + (i + 1)}
              required={i === 0}
              defaultValue=""
              onChange={(e) =>
                setValues({
                  ...values,
                  [i]: { id: e.target.value, q: values[i]?.q || 1 },
                })
              }
            >
              <option value="">
                {i ? "Sin producto adicional" : "Selecciona un producto"}
              </option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {money(p.price)} · {p.stock} u.
                </option>
              ))}
            </select>
            <input
              name={"qty-" + i}
              type="number"
              aria-label={"Cantidad " + (i + 1)}
              defaultValue={1}
              required
              min={1}
              step={1}
              max={10000}
              onChange={(e) =>
                setValues({
                  ...values,
                  [i]: { id: values[i]?.id || "", q: Number(e.target.value) },
                })
              }
            />
          </div>
        ))}
        <button
          type="button"
          className="text-button"
          disabled={count >= 20}
          onClick={() => setCount(count + 1)}
        >
          <Plus size={15} />
          Añadir otra línea
        </button>
      </div>
      <div className="form-grid">
        <label>
          Origen del pedido
          <select name="channel">
            <option>Manual</option>
            <option>WhatsApp</option>
            <option>Instagram</option>
            <option>Web</option>
          </select>
        </label>
        <label>
          Zona de entrega
          <select name="paymentPlan" required defaultValue="">
            <option value="" disabled>
              Selecciona una zona
            </option>
            <option value="province-advance">Provincia · pago manual</option>
            <option value="lima-cod">Lima · pago manual</option>
          </select>
        </label>
      </div>
      <label>
        Notas
        <textarea name="notes" maxLength={2000} rows={2} />
      </label>
      <div className="order-total">
        <span>Total con envío incluido</span>
        <strong>{money(total)}</strong>
      </div>
    </>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useProjectSession } from "./project-session";
import { APP_PAGES, HOME_PAGE } from "@/lib/app-pages";
import { publishStorage, sizeText, STORAGE_PAGE, UNLIMITED_BYTES, useStorage, type StorageUsage } from "@/lib/storage-status";
/** One 48px row on every page; logout lives in the account menu. */
export function AppHeader({ beforeLogout }: { beforeLogout?: () => Promise<boolean> } = {}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !accountRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [menuOpen]);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true); setLogoutError("");
    try {
      if (beforeLogout && !(await beforeLogout())) throw new Error("作品尚未保存成功，暂未退出。请先重试保存。");
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("退出登录失败，请重试。");
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Clear all account-scoped client state after revoking the session.
      window.location.assign("/login?next=" + encodeURIComponent(pathname));
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "退出登录失败，请重试。");
      setLoggingOut(false);
    }
  };
  const session = useProjectSession();
  const [account, setAccount] = useState<{
    user: { displayName: string; email?: string; role: string };
    balance: { balanceCents: number; heldCents: number; expressBalanceCents: number; expressHeldCents: number };
    tenant: { internal: boolean; exempt?: boolean };
    pages: string[];
    enteredBy: { displayName: string } | null;
    quota: StorageUsage;
  } | null>(null);
  const storage = useStorage();
  // Shown once per page view; it comes back on the next page while the space is still full.
  const [fullDismissed, setFullDismissed] = useState(false);
  const [returning, setReturning] = useState(false);
  const returnToAdmin = async () => {
    if (returning) return;
    setReturning(true); setLogoutError("");
    try {
      if (beforeLogout && !(await beforeLogout())) throw new Error("作品尚未保存成功，暂未返回。请先重试保存。");
      const response = await fetch("/api/auth/return-admin", { method: "POST" });
      if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "返回管理员账号失败，请重试。");
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Reload every account-scoped client state as the administrator.
      window.location.assign("/admin");
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "返回管理员账号失败，请重试。");
      setReturning(false);
    }
  };
  useEffect(() => {
    let alive = true;
    const read = () =>
      fetch("/api/account", { cache: "no-store" })
        .then(async (r) => {
          if (r.ok) { const next = await r.json(); if (alive) { setAccount(next); publishStorage(next.quota); } }
        })
        .catch(() => {});
    void read();
    const timer = setInterval(() => {
      if (!document.hidden) void read();
    }, 60000);
    const focused = () => void read();
    window.addEventListener("focus", focused);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", focused);
    };
  }, []);
  return (
    <header className="product-header" aria-label="工作台顶部导航">
      <Link className="product-header__brand" href={HOME_PAGE} aria-label="先见 Foresee 首页">
        <img className="product-header__logo" src="/foresee/foresee-logo-h.svg" alt="先见 Foresee" width={156} height={29}/>
      </Link>
      <div className="product-header__controls">
        <nav className="product-header__nav" aria-label="主导航">
          {/* The tools only; the account pages live in the account menu. Until the account loads
              every tool shows, afterwards only the ones this account holds. */}
          {APP_PAGES.filter(page => !account || account.pages.includes(page.href)).map(page => (
            <Link key={page.href} href={page.href} aria-current={pathname === page.href ? "page" : undefined} className={pathname === page.href ? "active" : undefined}>
              {page.label}
            </Link>
          ))}
        </nav>
        {account?.enteredBy && (
          <div className="product-header__entered" role="status">
            <span>正在以「{account.user.displayName}」的身份操作</span>
            <button type="button" disabled={returning} onClick={() => void returnToAdmin()}>{returning ? "正在返回…" : "返回管理员"}</button>
          </div>
        )}
        <div className="product-header__credit" title={account && !(account.tenant.exempt ?? account.tenant.internal) ? `经典/通用余额 ${account.balance.balanceCents.toLocaleString()}（冻结 ${account.balance.heldCents}）· 极速通道余额 ${account.balance.expressBalanceCents.toLocaleString()}（冻结 ${account.balance.expressHeldCents}）` : undefined}>
          {account && !(account.tenant.exempt ?? account.tenant.internal) ? (
            <>
              <span className="product-header__muted">经典</span>
              <b>{account.balance.balanceCents.toLocaleString()}</b>
              <span className="product-header__muted">极速</span>
              <b>{account.balance.expressBalanceCents.toLocaleString()}</b>
              {(account.balance.heldCents + account.balance.expressHeldCents) > 0 && (
                <span className="product-header__held">冻结 {account.balance.heldCents + account.balance.expressHeldCents}</span>
              )}
            </>
          ) : (
            <>
              <span className="product-header__muted">积分</span>
              <b>{account ? "内部免计费" : "—"}</b>
            </>
          )}
        </div>
        {storage.usage && storage.usage.storageQuotaBytes < UNLIMITED_BYTES && (
          <Link className={`product-header__storage ${storage.level}`} href={STORAGE_PAGE} title="存储空间：点开看用在哪里、删掉不用的">
            <span className="product-header__muted">{storage.level === "full" ? "空间已满" : "空间"}</span>
            <b>{sizeText(storage.usage.bytesUsed)} / {sizeText(storage.usage.storageQuotaBytes)}</b>
            <i aria-hidden="true"><i style={{ width: `${Math.min(100, (storage.usage.bytesUsed / Math.max(1, storage.usage.storageQuotaBytes)) * 100)}%` }} /></i>
          </Link>
        )}
        <div className="product-header__account" ref={accountRef}>
          <button type="button" className="product-header__account-button" aria-haspopup="menu" aria-expanded={menuOpen} disabled={!session.user} onClick={() => setMenuOpen(open => !open)}>
            <span className="product-header__avatar">
              {(account?.user.displayName || session.user?.displayName)?.slice(0, 2) || "…"}
            </span>
            <span className="product-header__name">{account?.user.displayName || session.user?.displayName || "正在连接"}</span>
            <svg className="product-header__caret" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          {menuOpen && session.user && (
            <div className="product-header__menu" role="menu">
              {account?.user.email && <span className="product-header__menu-email">{account.user.email}</span>}
              {account && ((account.tenant.exempt ?? account.tenant.internal) ? (
                <span className="product-header__menu-credit"><span>积分</span><b>内部免计费</b></span>
              ) : (
                <>
                  <span className="product-header__menu-credit"><span>经典/通用积分</span><b>{account.balance.balanceCents.toLocaleString()}</b></span>
                  <span className="product-header__menu-credit"><span>极速通道积分</span><b>{account.balance.expressBalanceCents.toLocaleString()}</b></span>
                </>
              ))}
              <Link role="menuitem" href="/account" aria-current={pathname === "/account" ? "page" : undefined} onClick={() => setMenuOpen(false)}>我的账户</Link>
              <Link role="menuitem" href={STORAGE_PAGE} aria-current={pathname === STORAGE_PAGE ? "page" : undefined} onClick={() => setMenuOpen(false)}>存储空间{storage.usage && storage.usage.storageQuotaBytes < UNLIMITED_BYTES ? `（${sizeText(storage.usage.bytesUsed)} / ${sizeText(storage.usage.storageQuotaBytes)}）` : ""}</Link>
              {account?.user.role === "admin" && <Link role="menuitem" href="/admin" aria-current={pathname === "/admin" ? "page" : undefined} onClick={() => setMenuOpen(false)}>管理后台</Link>}
              {account?.enteredBy && <button type="button" role="menuitem" disabled={returning} onClick={() => void returnToAdmin()}>返回管理员账号（{account.enteredBy.displayName}）</button>}
              <span className="product-header__menu-divider" aria-hidden="true" />
              <button type="button" role="menuitem" className="product-header__logout" disabled={loggingOut} onClick={() => void logout()}>{loggingOut ? "正在退出…" : "退出登录"}</button>
            </div>
          )}
        </div>
      </div>
      {logoutError && <div className="product-header__error" role="alert">{logoutError}</div>}
      {!logoutError && storage.level === "full" && !fullDismissed && pathname !== STORAGE_PAGE && (
        <div className="product-header__error" role="alert">
          存储空间已满，新的上传和出图会失败。<Link href={STORAGE_PAGE}>去清理 ›</Link>
          <button type="button" aria-label="关闭提示" onClick={() => setFullDismissed(true)}>×</button>
        </div>
      )}
      {session.error && <div className="product-header__error" role="alert">{session.error}<button type="button" disabled={session.busy} onClick={() => void session.refresh()}>重试连接</button></div>}
    </header>
  );
}

import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from "@angular/core";

import { isApiMode } from "@/lib/api/config";import { CommonModule } from "@angular/common";
import { NavigationEnd, Router, RouterLink, RouterOutlet } from "@angular/router";
import { toSignal } from "@angular/core/rxjs-interop";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { filter, map } from "rxjs";
import {
  LucideAngularModule,
  LogOut,
  Menu,
  Search,
  ChevronDown,
  Loader2,
  MapPinned,
} from "lucide-angular";

import "./ui/charte-v2-fonts";

import { hydrateSessionFromApi } from "@/lib/api/session";
import { logoutAuthSideEffects } from "@/lib/auth";
import { qualityCounts } from "@/lib/quality-nav";
import { CniAlertsService } from "./cni-alerts.service";
import { scoopNamesOf, scopedDossiers } from "@/lib/scope";
import { fmtDateTime } from "@/lib/format";
import type { Permission } from "@/lib/permissions";
import { BRAND, CRADESC } from "@/config/brand";
import { can } from "@/lib/store";
import { loadMeetingsIntoStore } from "@/lib/api/meetings";
import { LocaleService } from "./locale.service";
import { PreferencesService } from "./preferences.service";
import { ProducerWorkflow } from "./producer-workflow.service";
import { StoreService } from "./store.service";
import { SidebarNavComponent } from "./sidebar-nav.component";
import { CommandPaletteComponent } from "./command-palette.component";
import { ToastHostComponent } from "./toast-host.component";
import { UiModalA11yDirective } from "./ui/modal-a11y.directive";
import { BrandLogoComponent } from "./ui/brand-logo.component";
import { SnackbarComponent } from "./ui/snackbar.component";
import { SnackbarService } from "./ui/snackbar.service";
import { IconComponent, type IconName } from "./ui/icon.component";

/** Une seule hydratation par chargement de page (plusieurs `<app-shell>` possibles). */
let sessionHydration: Promise<void> | null = null;
function ensureSessionHydrated(): Promise<void> {
  if (!sessionHydration) {
    sessionHydration = hydrateSessionFromApi().then(() => undefined);
  }
  return sessionHydration;
}

/**
 * Layout persistant de l'application connectée (« app shell ») : menu latéral, barre du haut,
 * recherche universelle, toasts, session. Monté UNE fois par la route sans segment `pages/(app).page.ts` ;
 * à chaque navigation, seul le contenu du `<router-outlet>` change (SPA, pas de reconstruction du cadre).
 * Le contrôle des droits de chaque page reste dans `<app-shell perm area>` (voir `app-shell.component.ts`).
 */
@Component({
  selector: "app-layout",
  imports: [
    CommonModule,
    RouterLink,
    RouterOutlet,
    LucideAngularModule,
    SidebarNavComponent,
    CommandPaletteComponent,
    ToastHostComponent,
    UiModalA11yDirective,
    BrandLogoComponent,
    IconComponent,
    SnackbarComponent,
  ],
  styles: `
    /* Pas de « display » ici : il écraserait les utilitaires responsive (hidden / lg:grid). */
    .icon-btn {
      height: 40px;
      width: 40px;
      place-items: center;
      border-radius: 12px;
      cursor: pointer;
      transition: background-color 0.15s ease;
    }
    .rail-toggle {
      color: color-mix(in oklab, var(--v2-blanc) 70%, transparent);
    }
    .rail-toggle:hover {
      background: var(--v2-foret-carte);
      color: var(--v2-blanc);
    }
    .top-btn {
      cursor: pointer;
      transition:
        background-color 0.15s ease,
        border-color 0.15s ease;
    }
    .top-btn:hover {
      border-color: var(--v2-gris-trait);
    }
    .icon-btn:focus-visible,
    .top-btn:focus-visible,
    .menu-item:focus-visible {
      outline: 2px solid var(--v2-foret);
      outline-offset: 2px;
    }
    .rail-toggle:focus-visible,
    .cradesc-card:focus-visible {
      outline: 2px solid var(--v2-citron);
      outline-offset: 2px;
    }
    .menu-item {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 10px;
      border-radius: 12px;
      padding: 10px 12px;
      text-align: left;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .menu-item:hover {
      background: var(--v2-sauge);
    }
    .round-btn {
      position: relative;
      display: grid;
      height: 44px;
      width: 44px;
      place-items: center;
      border-radius: 14px;
      color: var(--v2-ardoise);
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .round-btn:hover,
    .round-btn.on {
      background: var(--v2-blanc);
      color: var(--v2-foret);
      box-shadow: inset 0 0 0 1px var(--v2-bord-carte);
    }
    .round-btn:focus-visible {
      outline: 2px solid var(--v2-foret);
      outline-offset: 2px;
    }
    .count {
      position: absolute;
      top: 5px;
      right: 4px;
      min-width: 18px;
      height: 18px;
      border-radius: 999px;
      padding: 0 5px;
      font-size: 11px;
      font-weight: 800;
      line-height: 18px;
      text-align: center;
      background: var(--v2-erreur-fg);
      color: var(--v2-blanc);
      box-shadow: 0 0 0 2px var(--v2-creme);
    }
    .pop {
      position: absolute;
      right: 0;
      top: calc(100% + 10px);
      z-index: 60;
      max-width: calc(100vw - 24px);
      border-radius: 20px;
      border: 1px solid var(--v2-bord-carte);
      background: var(--v2-blanc);
      color: var(--v2-encre);
      box-shadow: var(--v2-ombre-modale);
      animation: pop-in 0.18s ease both;
    }
    @keyframes pop-in {
      from { opacity: 0; transform: translateY(-6px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .notif {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      border-radius: 14px;
      padding: 10px;
      cursor: pointer;
    }
    .notif:hover,
    .pop-item:hover {
      background: var(--v2-sauge);
    }
    .pop-item {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 12px;
      border-radius: 12px;
      padding: 10px 12px;
      text-align: left;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .pop-item.is-soon {
      cursor: not-allowed;
      color: var(--v2-gris-texte);
    }
    .pop-item.is-soon:hover {
      background: none;
    }
    .pop-link {
      font-weight: 700;
      color: var(--v2-foret-clair);
      cursor: pointer;
    }
    .pop-link:hover {
      text-decoration: underline;
    }
    .soon-pill {
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 700;
      background: var(--v2-lin);
      color: var(--v2-gris-texte);
    }
    .kbd {
      border-radius: 8px;
      border: 1px solid var(--v2-bord-carte);
      padding: 1px 6px;
      font-family: var(--v2-font-mono);
      font-size: 11px;
      font-weight: 700;
      background: var(--v2-creme);
    }
    .seg {
      display: inline-flex;
      gap: 2px;
      border-radius: 10px;
      padding: 2px;
      background: var(--v2-creme);
    }
    .seg button {
      border-radius: 8px;
      padding: 3px 9px;
      font-size: 12px;
      font-weight: 800;
      color: var(--v2-gris-texte);
      cursor: pointer;
    }
    .seg button.on {
      background: var(--v2-foret);
      color: var(--v2-blanc);
    }
    @media (prefers-reduced-motion: reduce) {
      .pop { animation: none; }
    }
    .sidebar {
      transition: width 0.25s cubic-bezier(0.32, 0.72, 0, 1);
    }
    @media (prefers-reduced-motion: reduce) {
      .sidebar {
        transition: none;
      }
    }
  `,
  template: `
    @if (loggingOut()) {
      <div
        class="charte-v2 fixed inset-0 z-[200] flex flex-col"
        role="status"
        [attr.aria-label]="t()('shell.logout.loading')"
      >
        <div class="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-4 px-4 py-10 md:px-10">
          <div class="h-8 w-64 animate-pulse rounded-[12px]" style="background: var(--v2-lin)"></div>
          <div class="h-4 w-full max-w-md animate-pulse rounded" style="background: var(--v2-lin)"></div>
          <div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            @for (_ of skeletonCards; track $index) {
              <div class="h-32 animate-pulse rounded-[24px]" style="background: var(--v2-lin)"></div>
            }
          </div>
          <p class="mt-auto flex items-center justify-center gap-2 pb-8 text-sm font-semibold" style="color: var(--v2-gris-texte)">
            <lucide-angular [img]="icons.loader" [size]="16" class="animate-spin" aria-hidden="true" />
            {{ t()("shell.logout.loading") }}
          </p>
        </div>
      </div>
    } @else if (!ready()) {
      <div class="charte-v2 flex min-h-screen items-center justify-center gap-2 text-sm font-semibold" style="color: var(--v2-gris-texte)">
        <lucide-angular [img]="icons.loader" [size]="16" class="animate-spin" aria-hidden="true" />
        {{ t()("shell.loading") }}
      </div>
    } @else if (!session()) {
      <!-- redirect effect below handles navigation; render nothing meanwhile -->
    } @else {
      <div class="charte-v2 flex min-h-screen">
        <aside
          class="sidebar sticky top-0 z-30 hidden h-svh shrink-0 self-start lg:block"
          [style.width.px]="collapsed() ? 84 : 272"
        >
          <ng-container [ngTemplateOutlet]="sidebarContent" [ngTemplateOutletContext]="{ rail: collapsed() }" />
        </aside>
        @if (mobileOpen()) {
          <div class="fixed inset-0 z-50 flex lg:hidden">
            <div
              class="absolute inset-0"
              style="background: color-mix(in oklab, var(--v2-encre) 50%, transparent)"
              (click)="mobileOpen.set(false)"
            ></div>
            <div
              class="relative flex h-full w-[288px] max-w-[85vw] flex-col"
              style="box-shadow: var(--v2-ombre-modale)"
              role="dialog"
              aria-modal="true"
              [attr.aria-label]="t()('shell.openMenu')"
              uiModalA11y
              (dismiss)="mobileOpen.set(false)"
            >
              <ng-container [ngTemplateOutlet]="sidebarContent" [ngTemplateOutletContext]="{ rail: false }" />
            </div>
          </div>
        }

        <div class="flex min-w-0 flex-1 flex-col">
          <header
            class="sticky top-0 z-40 border-b backdrop-blur"
            style="border-color: var(--v2-lin); background: color-mix(in oklab, var(--v2-creme) 88%, transparent)"
          >
            <div class="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-5 md:h-[72px] md:px-10">
              <button
                type="button"
                class="icon-btn grid shrink-0 lg:hidden"
                style="color: var(--v2-ardoise)"
                (click)="mobileOpen.set(true)"
                [attr.aria-label]="t()('shell.openMenu')"
              >
                <lucide-angular [img]="icons.menu" [size]="22" />
              </button>
              <div class="min-w-0 flex-1">
                <span
                  class="inline-flex max-w-full items-center gap-2 truncate rounded-full px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em]"
                  style="font-family: var(--v2-font-mono); background: var(--v2-sauge); color: var(--v2-foret)"
                >
                  <lucide-angular [img]="icons.scope" [size]="14" class="shrink-0" />
                  <span class="truncate">{{ scopeLabel() }}</span>
                </span>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  (click)="openPalette()"
                  [attr.aria-label]="t()('shell.searchAria')"
                  class="top-btn inline-flex h-11 items-center gap-2 rounded-[14px] border px-3 text-sm font-semibold xl:w-72"
                  style="border-color: var(--v2-bord-carte); background: var(--v2-blanc); color: var(--v2-gris-texte)"
                >
                  <lucide-angular [img]="icons.search" [size]="18" class="shrink-0" aria-hidden="true" />
                  <span class="hidden flex-1 truncate text-left xl:inline">{{ t()("shell.searchAria") }}</span>
                  <kbd
                    class="hidden shrink-0 rounded-[8px] border px-1.5 py-0.5 text-[11px] font-bold xl:inline"
                    style="font-family: var(--v2-font-mono); border-color: var(--v2-bord-carte); background: var(--v2-creme)"
                    >{{ modKey() }} K</kbd
                  >
                </button>
                <!-- Notifications · Centre d'aide · Paramètres -->
                <div class="relative flex items-center gap-1" data-top-menu>
                  <button
                    type="button"
                    class="round-btn"
                    [class.on]="topMenu() === 'notif'"
                    [attr.aria-label]="t()('shell.notif.title')"
                    [attr.aria-expanded]="topMenu() === 'notif'"
                    aria-haspopup="dialog"
                    (click)="toggleTop('notif', $event)"
                  >
                    <ui-icon name="notifications" [size]="22" />
                    @if (unreadCount() > 0) {
                      <span class="count">{{ unreadCount() }}</span>
                    }
                  </button>
                  <button
                    type="button"
                    class="round-btn hidden sm:grid"
                    [class.on]="topMenu() === 'help'"
                    [attr.aria-label]="t()('shell.help.title')"
                    [attr.aria-expanded]="topMenu() === 'help'"
                    aria-haspopup="dialog"
                    (click)="toggleTop('help', $event)"
                  >
                    <ui-icon name="help" [size]="22" />
                  </button>
                  <button
                    type="button"
                    class="round-btn hidden sm:grid"
                    [class.on]="topMenu() === 'settings'"
                    [attr.aria-label]="t()('shell.settings.title')"
                    [attr.aria-expanded]="topMenu() === 'settings'"
                    aria-haspopup="dialog"
                    (click)="toggleTop('settings', $event)"
                  >
                    <ui-icon name="settings" [size]="22" />
                  </button>

                  @if (topMenu() === "notif") {
                    <div class="pop w-[360px]" role="dialog" [attr.aria-label]="t()('shell.notif.title')">
                      <div class="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
                        <p class="text-[16px] font-extrabold tracking-[-0.01em]">{{ t()("shell.notif.title") }}</p>
                        @if (unreadCount() > 0) {
                          <button type="button" class="pop-link text-[13px]" (click)="markAllRead()">{{ t()("shell.notif.markAll") }}</button>
                        }
                      </div>
                      <ul class="max-h-[60vh] overflow-y-auto px-2 pb-2">
                        @for (notification of notifications(); track notification.id) {
                          <li>
                            <a class="notif" [routerLink]="notification.to" (click)="topMenu.set(null)">
                              <span class="grid size-10 shrink-0 place-items-center rounded-[12px]" [style.background]="notification.bg" [style.color]="notification.fg">
                                <ui-icon [name]="notification.icon" [size]="20" />
                              </span>
                              <span class="min-w-0 flex-1">
                                <span class="block text-[14px] font-bold leading-snug">{{ notification.title }}</span>
                                <span class="block text-[13px] font-medium" style="color: var(--v2-gris-texte)">{{ notification.body }}</span>
                              </span>
                              @if (!isRead(notification.id)) {
                                <span class="mt-1.5 size-2 shrink-0 rounded-full" style="background: var(--v2-vert-pousse)" [attr.aria-label]="t()('shell.notif.unread')"></span>
                              }
                            </a>
                          </li>
                        }
                      </ul>
                    </div>
                  }

                  @if (topMenu() === "help") {
                    <div class="pop w-[340px] p-2" role="dialog" [attr.aria-label]="t()('shell.help.title')">
                      <div class="px-3 pb-2 pt-3">
                        <p class="text-[16px] font-extrabold tracking-[-0.01em]">{{ t()("shell.help.title") }}</p>
                        <p class="text-[13px] font-medium" style="color: var(--v2-gris-texte)">{{ t()("shell.help.intro") }}</p>
                      </div>
                      <a routerLink="/dashboard/guide" class="pop-item" (click)="topMenu.set(null)">
                        <ui-icon name="menu_book" [size]="20" />
                        <span class="flex-1">{{ t()("shell.help.guide") }}</span>
                      </a>
                      <a routerLink="/dashboard/faq" class="pop-item" (click)="topMenu.set(null)">
                        <ui-icon name="quiz" [size]="20" />
                        <span class="flex-1">{{ t()("shell.help.faq") }}</span>
                      </a>
                      <div class="mx-2 mt-2 rounded-[16px] p-3" style="background: var(--v2-sauge)">
                        <p class="flex items-center gap-2 text-[14px] font-bold">
                          <ui-icon name="support_agent" [size]="20" /> {{ t()("shell.help.contact") }}
                        </p>
                        <a [href]="'mailto:' + cradesc.email" class="pop-link mt-2 flex items-center gap-2 text-[13px]">
                          <ui-icon name="mail" [size]="16" /> {{ cradesc.email }}
                        </a>
                        <a [href]="'tel:' + cradesc.phoneHref" class="pop-link mt-1 flex items-center gap-2 text-[13px]">
                          <ui-icon name="call" [size]="16" /> {{ cradesc.phone }}
                        </a>
                      </div>
                    </div>
                  }

                  @if (topMenu() === "settings") {
                    <div class="pop w-[320px] p-2" role="dialog" [attr.aria-label]="t()('shell.settings.title')">
                      <p class="px-3 pb-2 pt-3 text-[16px] font-extrabold tracking-[-0.01em]">{{ t()("shell.settings.title") }}</p>
                      <div class="pop-item cursor-default hover:bg-transparent">
                        <ui-icon name="language" [size]="20" />
                        <span class="flex-1">{{ t()("shell.settings.language") }}</span>
                        <span class="seg" role="radiogroup" [attr.aria-label]="t()('shell.settings.language')">
                          @for (localeOption of locales; track localeOption) {
                            <button
                              type="button"
                              role="radio"
                              [attr.aria-checked]="localeService.locale() === localeOption"
                              [class.on]="localeService.locale() === localeOption"
                              (click)="localeService.setLocale(localeOption)"
                            >
                              {{ localeOption.toUpperCase() }}
                            </button>
                          }
                        </span>
                      </div>
                      <button type="button" class="pop-item hidden lg:flex" (click)="toggleCollapsed()">
                        <ui-icon [name]="collapsed() ? 'left_panel_open' : 'left_panel_close'" [size]="20" />
                        <span class="flex-1">{{ collapsed() ? t()("shell.sidebar.expand") : t()("shell.sidebar.collapse") }}</span>
                      </button>
                      @if (canSee("user.manage")) {
                        <a class="pop-item" routerLink="/dashboard/utilisateurs" (click)="topMenu.set(null)">
                          <ui-icon name="manage_accounts" [size]="20" />
                          <span class="flex-1">{{ t()("nav.item.utilisateurs") }}</span>
                        </a>
                      }
                      @if (canSee("role.configure")) {
                        <a class="pop-item" routerLink="/dashboard/super-admin/parametres" (click)="topMenu.set(null)">
                          <ui-icon name="tune" [size]="20" />
                          <span class="flex-1">{{ t()("nav.item.superadminParametres") }}</span>
                        </a>
                      }
                      @if (canSee("config.manage")) {
                        <a class="pop-item" routerLink="/dashboard/referentiels" (click)="topMenu.set(null)">
                          <ui-icon name="dataset" [size]="20" />
                          <span class="flex-1">{{ t()("nav.item.referentiels") }}</span>
                        </a>
                      }
                    </div>
                  }
                </div>
                <div class="relative" data-account-menu>
                  <button
                    type="button"
                    class="top-btn flex max-w-[12rem] shrink-0 items-center gap-2.5 rounded-[14px] border border-transparent p-1 pr-2 text-left sm:max-w-[14rem] xl:max-w-[22rem]"
                    [attr.aria-label]="t()('shell.accountAria')"
                    [attr.aria-expanded]="accountMenuOpen()"
                    aria-haspopup="menu"
                    (click)="toggleAccountMenu($event)"
                  >
                    <span
                      class="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold"
                      style="background: var(--v2-foret); color: var(--v2-citron)"
                    >
                      {{ initials() }}
                    </span>
                    <span class="hidden min-w-0 leading-tight xl:block">
                      <span class="block truncate text-sm font-bold" style="color: var(--v2-encre)">{{ session()!.name }}</span>
                      <span class="mt-0.5 flex min-w-0 items-center gap-1">
                        <span class="min-w-0 shrink-0 truncate rounded-full px-2 py-0.5 text-[10.5px] font-bold" style="background: var(--v2-sauge); color: var(--v2-foret)">{{
                          roleBadge()
                        }}</span>
                        @if (scopeBadge(); as badge) {
                          <span class="min-w-0 truncate rounded-full px-2 py-0.5 text-[10.5px] font-bold" style="background: var(--v2-citron); color: var(--v2-foret)">{{
                            badge
                          }}</span>
                        }
                      </span>
                    </span>
                    <lucide-angular [img]="icons.chevronDown" [size]="16" class="hidden shrink-0 xl:block" style="color: var(--v2-gris-texte)" />
                  </button>
                  @if (accountMenuOpen()) {
                    <div
                      role="menu"
                      class="absolute right-0 top-full z-[60] mt-2 w-72 rounded-[16px] border p-1.5"
                      style="border-color: var(--v2-bord-carte); background: var(--v2-blanc); box-shadow: var(--v2-ombre-modale)"
                    >
                      <a
                        role="menuitem"
                        class="pop-item"
                        routerLink="/dashboard/profil"
                        (click)="accountMenuOpen.set(false)"
                      >
                        <ui-icon name="person" [size]="20" />
                        <span class="flex-1">Mon profil</span>
                      </a>
                      <button
                        type="button"
                        role="menuitem"
                        class="pop-item"
                        [attr.aria-expanded]="profileOpen()"
                        (click)="profileOpen.set(!profileOpen())"
                      >
                        <ui-icon name="mail" [size]="20" />
                        <span class="flex-1">E-mail du compte</span>
                        <lucide-angular
                          [img]="icons.chevronDown"
                          [size]="16"
                          style="color: var(--v2-gris-texte); transition: transform 0.15s ease"
                          [style.transform]="profileOpen() ? 'rotate(180deg)' : 'none'"
                        />
                      </button>
                      @if (profileOpen()) {
                        <dl class="mx-2 mb-1 mt-1 grid gap-2.5 rounded-[14px] p-3 text-[13px]" style="background: var(--v2-creme)">
                          <div>
                            <dt class="text-[11px] font-bold uppercase tracking-wide" style="color: var(--v2-ardoise)">E-mail</dt>
                            <dd class="truncate font-bold">{{ session()!.email }}</dd>
                          </div>
                        </dl>
                      }
                      <div class="my-1 h-px" style="background: var(--v2-separateur)"></div>
                      <button type="button" role="menuitem" class="pop-item" style="color: var(--v2-erreur-fg)" (click)="logout()">
                        <ui-icon name="arrow_outward" [size]="20" />
                        <span class="flex-1">{{ t()("shell.logout") }}</span>
                      </button>
                    </div>
                  }
                </div>
              </div>
            </div>
          </header>
          <main class="mx-auto w-full max-w-[1400px] flex-1 px-4 py-7 md:px-10 md:py-10">
            <router-outlet />
          </main>
        </div>
      </div>
      <app-command-palette />
      <app-toast-host />
      <!-- Snackbar de la charte V2, partagée par toutes les pages connectées (SnackbarService). -->
      <ui-snackbar class="charte-v2-snack" />
    }

    <ng-template #sidebarContent let-rail="rail">
      <nav class="flex h-full flex-col" style="background: var(--v2-foret); color: var(--v2-blanc)">
        <!-- Marque + bouton replier/déplier -->
        <div
          class="flex shrink-0 items-center pb-5 pt-5"
          [class.justify-between]="!rail"
          [class.flex-col]="rail"
          [class.gap-3]="rail"
          [class.px-5]="!rail"
          [class.px-2]="rail"
        >
          <a [routerLink]="['/dashboard', session()!.role]" class="rounded-[10px]" [attr.aria-label]="brand.name">
            <ui-brand-logo variant="inverse" [size]="rail ? 34 : 40" [wordmark]="!rail" />
          </a>
          <button
            type="button"
            class="icon-btn rail-toggle hidden lg:grid"
            [attr.aria-label]="rail ? t()('shell.sidebar.expand') : t()('shell.sidebar.collapse')"
            [attr.title]="rail ? t()('shell.sidebar.expand') : t()('shell.sidebar.collapse')"
            [attr.aria-expanded]="!rail"
            (click)="toggleCollapsed()"
          >
            <ui-icon [name]="rail ? 'left_panel_open' : 'left_panel_close'" [size]="22" />
          </button>
        </div>

        @if (session(); as currentSession) {
          <app-sidebar-nav [session]="currentSession" [path]="path()" [badge]="badgeFn" [collapsed]="rail" />
        }

        <!-- Porteur : CRADESC -->
        <div class="mt-auto shrink-0 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" style="border-color: var(--v2-foret-trait)">
          <a
            [href]="cradesc.url"
            target="_blank"
            rel="noopener noreferrer"
            class="cradesc-card flex items-center gap-3 rounded-[16px] p-2"
            [class.justify-center]="rail"
            style="background: var(--v2-blanc); color: var(--v2-encre)"
            [attr.aria-label]="t()('auth.cradesc.visit')"
            [attr.title]="rail ? cradesc.acronym : null"
          >
            <img [src]="cradesc.emblem" alt="" width="48" height="42" class="h-9 w-auto shrink-0" />
            @if (!rail) {
              <span class="min-w-0 leading-tight">
                <span
                  class="block text-[10px] font-bold uppercase tracking-[0.08em]"
                  style="font-family: var(--v2-font-mono); color: var(--v2-foret-clair)"
                  >{{ t()("auth.cradesc.carriedBy") }}</span
                >
                <span class="block text-[15px] font-extrabold" style="color: var(--v2-terre)">{{ cradesc.acronym }}</span>
                <span class="block truncate text-[11px] font-semibold" style="color: var(--v2-foret-clair)">{{ cradesc.urlLabel }}</span>
              </span>
            }
          </a>
        </div>
      </nav>
    </ng-template>
  `,
})
export class AppLayoutComponent {

  private readonly palette = viewChild(CommandPaletteComponent);

  protected readonly store = inject(StoreService);
  protected readonly localeService = inject(LocaleService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly snackbar = inject(SnackbarService);
  private lastThrottleNotice = 0;
  private readonly producerWorkflow = inject(ProducerWorkflow);

  protected readonly t = this.localeService.t;
  protected readonly brand = BRAND;
  protected readonly cradesc = CRADESC;
  protected readonly skeletonCards = [0, 1, 2, 3, 4, 5];
  protected readonly icons = {
    menu: Menu,
    search: Search,
    chevronDown: ChevronDown,
    logOut: LogOut,
    loader: Loader2,
    scope: MapPinned,
  };

  protected readonly ready = signal(false);
  protected readonly loggingOut = signal(false);
  protected readonly session = computed(() => this.store.state().session);
  protected readonly path = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly modKey = signal<"⌘" | "Ctrl">("Ctrl");

  protected readonly mobileOpen = signal(false);
  /** Menu latéral replié en rail d'icônes (grand écran), mémorisé dans le navigateur. */
  private readonly preferences = inject(PreferencesService);
  private readonly cniAlerts = inject(CniAlertsService);
  /** Menu replié : préférence du compte (serveur), dépliée par défaut. */
  protected readonly collapsed = computed(() => this.preferences.preferences().sidebarCollapsed ?? false);
  protected readonly accountMenuOpen = signal(false);
  /** Sous-menu « Profil » du menu du compte (rôle, périmètre, e-mail). */
  protected readonly profileOpen = signal(false);
  /** Panneau ouvert dans la barre du haut (notifications, aide, paramètres). */
  protected readonly topMenu = signal<"notif" | "help" | "settings" | null>(null);
  protected readonly locales = ["fr", "wo"] as const;
  private readonly readIds = signal<ReadonlySet<string>>(new Set());

  /**
   * Notifications calculées sur les données réelles du store (filtrées par droits et périmètre).
   * Seule la sauvegarde nocturne est simulée, en attendant le branchement de l'API.
   */
  protected readonly notifications = computed(() => {
    const s = this.store.state();
    const session = s.session;
    if (!session) return [];
    const t = this.t();
    const list: { id: string; icon: IconName; bg: string; fg: string; title: string; body: string; to: string }[] = [];

    if (can(session, "dossier.review") || can(session, "dossier.create")) {
      const pending = scopedDossiers(s.dossiers, session)
        .filter((d) => d.status === "soumis" || d.status === "en examen")
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
      if (pending.length) {
        const days = Math.max(0, Math.floor((Date.now() - new Date(pending[0]!.updatedAt).getTime()) / 86_400_000));
        list.push({
          id: `dossiers-${pending.length}`,
          icon: "folder_shared",
          bg: "var(--v2-info-bg)",
          fg: "var(--v2-info-fg)",
          title: t("shell.notif.dossiers", { count: pending.length }),
          body: t("shell.notif.dossiersBody", { days }),
          to: "/dashboard/dossiers",
        });
      }
    }
    if (can(session, "alert.manage") || can(session, "quality.review")) {
      const open = s.alerts.filter((a) => a.status === "ouvert");
      if (open.length) {
        const critical = open.filter((a) => a.severity === "élevée").length;
        list.push({
          id: `alertes-${open.length}`,
          icon: "warning",
          bg: critical ? "var(--v2-erreur-bg)" : "var(--v2-attente-bg)",
          fg: critical ? "var(--v2-erreur-fg)" : "var(--v2-attente-fg)",
          title: t("shell.notif.alerts", { count: this.localeService.formatNumber(open.length) }),
          body: t("shell.notif.alertsBody", { critical }),
          to: "/dashboard/qualite/alertes",
        });
      }
    }
    if (can(session, "meeting.read")) {
      const now = new Date().toISOString();
      const next = s.meetings
        .filter((m) => m.status === "planifiée" && m.date >= now)
        .sort((a, b) => a.date.localeCompare(b.date))[0];
      if (next) {
        list.push({
          id: `reunion-${next.id}`,
          icon: "event_upcoming",
          bg: "var(--v2-sauge)",
          fg: "var(--v2-foret)",
          title: t("shell.notif.meeting", { title: next.title }),
          body: t("shell.notif.meetingBody", { date: fmtDateTime(next.date), place: next.place }),
          to: `/dashboard/reunions/${next.id}`,
        });
      }
    }
    return list;
  });

  protected readonly unreadCount = computed(
    () => this.notifications().filter((n) => !this.readIds().has(n.id)).length,
  );

  protected isRead(id: string): boolean {
    return this.readIds().has(id);
  }

  protected markAllRead(): void {
    this.readIds.set(new Set(this.notifications().map((n) => n.id)));
  }

  protected canSee(permission: Permission): boolean {
    return can(this.session(), permission);
  }

  protected toggleTop(menu: "notif" | "help" | "settings", event: Event): void {
    event.stopPropagation();
    this.accountMenuOpen.set(false);
    this.topMenu.update((current) => (current === menu ? null : menu));
  }

  protected readonly scopeLabel = computed(() => {
    const session = this.session();
    if (!session) return "";
    if (session.scope.kind === "consolidé") return this.t()("shell.scope.consolidated");
    return scoopNamesOf(session, this.store.state().scoops);
  });

  /**
   * Badges sous le nom : le rôle, rattaché à son organisation.
   * Rôles du réseau (super administrateur, administrateur) : le rôle, puis « CRADESC » dans un badge à part.
   * Autres rôles : le rôle, puis la coopérative (ou les coopératives) du compte ; « Vue consolidée » si le compte voit tout.
   */
  protected readonly roleBadge = computed(() => {
    const session = this.session();
    if (!session) return "";
    return this.store.roleLabel(session.role);
  });

  protected readonly scopeBadge = computed(() => {
    const session = this.session();
    if (!session) return null;
    if (session.role === "superadmin" || session.role === "admin") return "CRADESC";
    return this.scopeLabel() || null;
  });

  protected readonly initials = computed(() => {
    const session = this.session();
    if (!session) return "";
    return session.name
      .split(" ")
      .map((w) => w[0])
      .slice(0, 2)
      .join("");
  });

  protected readonly badgeFn = (to: string): number => {
    const session = this.session();
    if (!session) return 0;
    if (to !== "/dashboard/qualite") return 0;
    const seesAlerts = can(session, "alert.manage") || can(session, "quality.review");
    // Mode API : les listes ne sont chargées que sur certains écrans, un total calculé ici changerait d'une page à
    // l'autre. La pastille compte donc les seules alertes ouvertes lues sur le serveur ; le détail est dans Qualité.
    if (isApiMode()) return seesAlerts ? this.cniAlerts.openCount() : 0;
    const q = qualityCounts(this.store.state(), seesAlerts ? this.cniAlerts.openCount() : 0);
    return (
      (can(session, "quality.review") ? q.doublons : 0) +
      (seesAlerts ? q.alertes : 0) +
      (can(session, "correction.manage") ? q.corrections : 0)
    );
  };

  /**
   * Écrans qui lisent une page (ou une fiche) à la fois sur le serveur : aucun chargement complet. Tous les autres
   * demandent encore les listes entières, une seule fois par session et seulement à leur ouverture.
   */
  private loadForRoute(url: string): void {
    const path = url.split(/[?#]/)[0].replace(/\/+$/, "");
    // Adresse de démarrage (avant la redirection vers la page du rôle) : rien à charger.
    if (!path || path === "/" || path === "/dashboard") return;
    if (path === "/login" || path === "/dashboard/rapports" || path.startsWith("/dashboard/producteurs")) return;
    // Accueil (`/dashboard/<rôle>`) : tout vient du résumé serveur, aucune liste complète à télécharger.
    const role = this.store.state().session?.role;
    // Session pas encore chargée : rien ne part ; l'effet ci-dessous relance dès qu'elle est prête.
    if (!role) return;
    if (path === `/dashboard/${role}`) return;
    void this.producerWorkflow.ensureFullLists();
    this.store.ensureMembers();
  }

  constructor() {
    effect(() => {
      if (this.cniAlerts.canView()) untracked(() => void this.cniAlerts.refresh());
    });
    afterNextRender(() => {
      if (typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent)) {
        this.modKey.set("⌘");
      }
      void ensureSessionHydrated().finally(() => {
        this.ready.set(true);
        // Mode API : les réunions viennent du serveur (aucun effet en démonstration).
        void loadMeetingsIntoStore();
      });

      const onDocClick = (event: MouseEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (!target.closest("[data-account-menu]")) this.accountMenuOpen.set(false);
        if (!target.closest("[data-top-menu]")) this.topMenu.set(null);
      };
      document.addEventListener("click", onDocClick);

      // Le serveur demande de patienter (429) : le site réessaie tout seul ; on prévient, sans répéter le message.
      const onThrottled = (event: Event) => {
        const waitMs = (event as CustomEvent<{ waitMs: number }>).detail?.waitMs ?? 0;
        if (Date.now() - this.lastThrottleNotice < 10_000) return;
        this.lastThrottleNotice = Date.now();
        this.snackbar.info(this.t()("common.throttled", { seconds: Math.max(1, Math.round(waitMs / 1000)) }), 6000);
      };
      window.addEventListener("api:throttled", onThrottled);
      this.destroyRef.onDestroy(() => window.removeEventListener("api:throttled", onThrottled));
      this.destroyRef.onDestroy(() => document.removeEventListener("click", onDocClick));
    });

    // Mode API : dossiers et corrections lus à l'ouverture de session. Producteurs, parcelles et membres ne sont
    // plus téléchargés d'office : la page Producteurs lit une page à la fois, les autres écrans les demandent.
    effect(() => {
      const email = this.session()?.email;
      if (email && this.ready()) untracked(() => void this.producerWorkflow.hydrate());
    });
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((e) => this.loadForRoute(e.urlAfterRedirects));
    effect(() => {
      if (this.session()?.email && this.ready()) untracked(() => this.loadForRoute(this.router.url));
    });

    // Redirige vers /login s'il n'y a pas de session.
    effect(() => {
      if (this.ready() && !this.session()) void this.router.navigateByUrl("/login");
    });

    // Ferme le menu mobile au changement de route (sur chaque changement de `path`).
    effect(() => {
      this.path();
      this.mobileOpen.set(false);
      this.accountMenuOpen.set(false);
      this.topMenu.set(null);
    });

    // Session expiry watcher (every 15s), logs out silently — no toast lib ported yet.
    const interval = setInterval(() => {
      const session = this.session();
      if (session && Date.now() > session.expiresAt) {
        this.logout();
      }
    }, 15000);
    this.destroyRef.onDestroy(() => clearInterval(interval));
  }

  protected toggleCollapsed(): void {
    this.preferences.update({ sidebarCollapsed: !this.collapsed() });
  }

  protected toggleAccountMenu(event: Event): void {
    event.stopPropagation();
    this.topMenu.set(null);
    this.profileOpen.set(false);
    this.accountMenuOpen.update((open) => !open);
  }

  protected logout(): void {
    if (this.loggingOut()) return;
    this.accountMenuOpen.set(false);
    this.loggingOut.set(true);
    window.setTimeout(() => {
      logoutAuthSideEffects();
      this.store.actions.logout();
      void this.router.navigateByUrl("/login").finally(() => this.loggingOut.set(false));
    }, 450);
  }

  protected openPalette(): void {
    this.palette()?.show();
  }
}

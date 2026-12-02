import "@shared/ui/charte-v2-fonts";

import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";

import { CRADESC } from "@/config/brand";
import { BrandLogoComponent } from "@shared/ui";

type Section = { id: string; title: string; paragraphs?: string[]; items?: string[]; table?: { head: string[]; rows: string[][] } };

/** Date de dernière mise à jour du texte : à changer à chaque modification de la politique. */
const UPDATED_AT = "2 décembre 2026";

/**
 * Politique de confidentialité, publique (`/confidentialite`, sans connexion ni code d'accès).
 * Le CRADESC est le responsable du traitement.
 * Cadre : loi sénégalaise n° 2008-12 du 25 janvier 2008 sur la protection des données à caractère personnel.
 */
@Component({
  selector: "app-confidentialite-page",
  imports: [BrandLogoComponent, RouterLink],
  host: { class: "charte-v2 block" },
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--v2-creme);
      color: var(--v2-encre);
      font-family: var(--v2-font);
    }
    .hero {
      background: var(--v2-foret);
      color: var(--v2-blanc);
      padding: 28px 20px 40px;
    }
    .in {
      margin: 0 auto;
      max-width: 860px;
    }
    .top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .back {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      border: 1.5px solid color-mix(in oklab, var(--v2-blanc) 40%, transparent);
      padding: 8px 16px;
      font-size: 14px;
      font-weight: 700;
      color: var(--v2-blanc);
      text-decoration: none;
    }
    .back:hover {
      background: color-mix(in oklab, var(--v2-blanc) 12%, transparent);
    }
    h1 {
      margin: 26px 0 0;
      font-size: clamp(28px, 5vw, 42px);
      font-weight: 800;
      line-height: 1.08;
      letter-spacing: -0.03em;
    }
    .lead {
      margin-top: 14px;
      max-width: 62ch;
      font-size: 17px;
      font-weight: 500;
      line-height: 1.6;
      color: color-mix(in oklab, var(--v2-blanc) 82%, transparent);
    }
    .chip {
      display: inline-block;
      margin-top: 18px;
      border-radius: 999px;
      background: var(--v2-citron);
      color: var(--v2-foret);
      padding: 4px 14px;
      font-size: 13px;
      font-weight: 800;
    }
    .body {
      display: grid;
      gap: 18px;
      padding: 28px 20px 64px;
    }
    .toc {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .toc a {
      border-radius: 999px;
      border: 1.5px solid var(--v2-gris-trait);
      background: var(--v2-blanc);
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 700;
      color: var(--v2-foret);
      text-decoration: none;
    }
    .toc a:hover {
      background: var(--v2-sauge);
      border-color: var(--v2-foret);
    }
    section {
      scroll-margin-top: 20px;
      border-radius: 24px;
      border: 1px solid var(--v2-bord-carte);
      background: var(--v2-blanc);
      padding: 24px 26px;
    }
    h2 {
      margin: 0 0 12px;
      font-size: 21px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    p {
      margin: 0 0 10px;
      font-size: 15.5px;
      line-height: 1.7;
      color: var(--v2-ardoise);
    }
    ul {
      margin: 6px 0 0;
      padding-left: 20px;
      display: grid;
      gap: 6px;
      font-size: 15.5px;
      line-height: 1.65;
      color: var(--v2-ardoise);
    }
    .tablewrap {
      margin-top: 10px;
      overflow-x: auto;
      border: 1px solid var(--v2-bord-carte);
      border-radius: 16px;
    }
    table {
      width: 100%;
      min-width: 560px;
      border-collapse: collapse;
      font-size: 14.5px;
    }
    th {
      background: var(--v2-sauge);
      padding: 11px 14px;
      text-align: left;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--v2-foret);
    }
    td {
      border-top: 1px solid var(--v2-bord-carte);
      padding: 11px 14px;
      vertical-align: top;
      line-height: 1.55;
      color: var(--v2-ardoise);
    }
    td:first-child {
      font-weight: 800;
      color: var(--v2-encre);
    }
    a.link {
      font-weight: 800;
      color: var(--v2-foret-clair);
    }
    .contact {
      display: grid;
      gap: 4px;
      margin-top: 10px;
      border-radius: 18px;
      background: var(--v2-sauge);
      padding: 16px 18px;
      font-size: 15px;
      font-weight: 600;
      color: var(--v2-foret);
    }
    footer {
      border-top: 1px solid var(--v2-bord-carte);
      padding-top: 18px;
      font-size: 13px;
      color: var(--v2-gris-texte);
    }
  `,
  template: `
    <header class="hero">
      <div class="in">
        <div class="top">
          <ui-brand-logo variant="inverse" [size]="44" />
          <a class="back" routerLink="/login">Retour à la connexion</a>
        </div>
        <h1>Politique de confidentialité</h1>
        <p class="lead">
          Mbay Diaay aide le CRADESC et les coopératives (SCOOP) de la zone des Niayes à gérer leurs membres, leurs
          producteurs et leur activité. Cette page explique, simplement, quelles informations la plateforme garde, pourquoi,
          qui peut les voir, et comment vous gardez la main dessus.
        </p>
        <span class="chip">Mise à jour le {{ updatedAt }}</span>
      </div>
    </header>

    <div class="in body">
      <nav class="toc" aria-label="Sommaire">
        @for (section of sections; track section.id) {
          <a [href]="'#' + section.id" (click)="go($event, section.id)">{{ section.title }}</a>
        }
      </nav>

      @for (section of sections; track section.id) {
        <section [id]="section.id">
          <h2>{{ section.title }}</h2>
          @for (paragraph of section.paragraphs ?? []; track paragraph) {
            <p>{{ paragraph }}</p>
          }
          @if (section.items?.length) {
            <ul>
              @for (item of section.items; track item) {
                <li>{{ item }}</li>
              }
            </ul>
          }
          @if (section.table; as table) {
            <div class="tablewrap">
              <table>
                <thead>
                  <tr>
                    @for (column of table.head; track column) {
                      <th>{{ column }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of table.rows; track row[0]) {
                    <tr>
                      @for (cell of row; track $index) {
                        <td>{{ cell }}</td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          @if (section.id === "droits" || section.id === "contact") {
            <div class="contact">
              <span>{{ cradesc.acronym }} · {{ cradesc.address }}</span>
              <a class="link" [href]="'mailto:' + cradesc.email">{{ cradesc.email }}</a>
              <a class="link" [href]="'tel:' + cradesc.phoneHref">{{ cradesc.phone }}</a>
            </div>
          }
        </section>
      }

      <footer>
        Mbay Diaay · porté par le {{ cradesc.acronym }}. Ce texte peut évoluer : la date de mise à jour ci-dessus indique la
        dernière version.
      </footer>
    </div>
  `,
})
export default class ConfidentialitePage {
  protected readonly cradesc = CRADESC;
  protected readonly updatedAt = UPDATED_AT;

  protected readonly sections: Section[] = [
    {
      id: "responsable",
      title: "Qui est responsable de vos données ?",
      paragraphs: [
        "Le CRADESC (Centre de Recherche et d'Action sur les Droits Économiques, Sociaux et Culturels) est le responsable du traitement : c'est lui qui décide pourquoi et comment les données de la plateforme sont utilisées.",
        "Seules les personnes habilitées par le CRADESC peuvent administrer la plateforme et accéder aux données, et uniquement pour les besoins décrits dans cette page.",
        "Ces traitements relèvent de la loi sénégalaise n° 2008-12 du 25 janvier 2008 sur la protection des données à caractère personnel. Le CRADESC accomplit les formalités prévues par cette loi auprès de la Commission de Protection des Données Personnelles (CDP), qui contrôle son application.",
      ],
    },
    {
      id: "donnees",
      title: "Quelles informations sont gardées ?",
      paragraphs: ["La plateforme ne garde que ce qui sert à gérer les coopératives et à accompagner les producteurs."],
      table: {
        head: ["Pour qui", "Informations", "D'où elles viennent"],
        rows: [
          [
            "Les personnes qui utilisent la plateforme",
            "Nom, adresse e-mail, téléphone, rôle, coopérative rattachée ; appareils utilisés pour l'application mobile (identifiant d'installation, modèle, version) ; actions effectuées (journal d'audit).",
            "Saisies à la création du compte ou lors des connexions.",
          ],
          [
            "Les producteurs et les membres",
            "Nom, sexe, âge, village, téléphone, numéro de pièce d'identité (CNI), situation d'adhésion, groupement ou GIE, photo, situation de handicap.",
            "Enquêtes de terrain (Kobo), fichier consolidé des coopératives, saisies des techniciens et des gestionnaires.",
          ],
          [
            "Les parcelles",
            "Contour et position GPS, surface, cultures, photos.",
            "Relevés de terrain des techniciens.",
          ],
          [
            "La vie de la coopérative",
            "Cotisations, réunions et procès-verbaux, documents, et pour les modules concernés : stocks d'intrants, crédits, ventes, charges, plans de culture.",
            "Saisies des gestionnaires et des équipes autorisées.",
          ],
          [
            "Fonctionnement du site",
            "Adresse IP et informations techniques de connexion, traces de sécurité (tentatives refusées, verrouillages).",
            "Collectées automatiquement lors de l'utilisation.",
          ],
        ],
      },
    },
    {
      id: "sensibles",
      title: "Informations qui demandent une attention particulière",
      paragraphs: [
        "Certaines informations sont plus délicates et reçoivent une protection renforcée :",
      ],
      items: [
        "Le numéro de pièce d'identité (CNI) : il n'est affiché en clair qu'aux personnes qui en ont le droit, et chaque consultation est enregistrée.",
        "La situation de handicap, qui relève des informations de santé : elle sert uniquement à des statistiques et à un accompagnement adapté.",
        "La position précise des parcelles : elle n'est visible que des équipes autorisées pour la coopérative concernée.",
        "Les photos de personnes et de parcelles : elles sont stockées sur nos serveurs, jamais publiées.",
      ],
    },
    {
      id: "usages",
      title: "À quoi servent ces informations ?",
      items: [
        "Tenir à jour la liste des producteurs, des membres et des coopératives, et vérifier la qualité des données (doublons, anomalies).",
        "Suivre l'activité des coopératives : cotisations, réunions, stocks, crédits, ventes, charges, campagnes agricoles.",
        "Produire des statistiques et des rapports pour le CRADESC et les coopératives.",
        "Cartographier les parcelles pour mieux accompagner les producteurs.",
        "Assurer la sécurité de la plateforme et savoir qui a fait quoi.",
      ],
      paragraphs: [
        "Nous n'utilisons pas ces informations pour de la publicité et nous ne les vendons à personne.",
      ],
    },
    {
      id: "acces",
      title: "Qui peut voir vos informations ?",
      items: [
        "Chaque personne ne voit que ce que son rôle autorise : un gestionnaire ne voit que sa coopérative, un technicien que les coopératives dont il s'occupe, l'équipe du CRADESC voit l'ensemble du réseau.",
        "Les actions sensibles (consultation d'une CNI, modification, fusion de fiches, export) sont enregistrées dans un journal : on peut retrouver qui a fait quoi et quand.",
        "Les personnes qui assurent la maintenance de la plateforme n'accèdent aux données que pour la maintenance et le dépannage, avec l'autorisation du CRADESC.",
        "Les informations ne sont pas communiquées à d'autres organisations sans base légale ou sans accord du CRADESC.",
      ],
    },
    {
      id: "tiers",
      title: "Services extérieurs utilisés",
      paragraphs: [
        "Pour fonctionner, la plateforme s'appuie sur quelques services extérieurs. Ils sont tous situés hors du Sénégal : les données de la plateforme sont hébergées en France, et seules les informations nécessaires sont transmises aux autres services. Le CRADESC encadre ces transferts conformément à la loi.",
      ],
      table: {
        head: ["Service", "À quoi il sert", "Ce qu'il reçoit"],
        rows: [
          [
            "Mapbox",
            "Fond de carte en 3D (page Carte).",
            "Les zones de carte affichées et votre adresse IP. Les contours des parcelles restent sur nos serveurs et ne lui sont pas transmis.",
          ],
          [
            "Esri",
            "Fond de carte satellite sur la fiche d'une parcelle.",
            "Les zones de carte affichées et votre adresse IP.",
          ],
          [
            "Resend",
            "Envoi des e-mails (codes de connexion, invitations, convocations aux réunions, rappels).",
            "L'adresse du destinataire et le contenu du message.",
          ],
          [
            "Hostinger (France)",
            "Hébergement : serveur privé virtuel (VPS) situé en France, qui fait fonctionner la plateforme et garde la base de données, les photos et les sauvegardes.",
            "L'ensemble des données de la plateforme, qu'il conserve pour le compte du CRADESC.",
          ],
        ],
      },
    },
    {
      id: "duree",
      title: "Combien de temps sont-elles gardées ?",
      table: {
        head: ["Informations", "Durée de conservation", "Ensuite"],
        rows: [
          ["Producteurs et membres", "Pendant leur participation aux activités du CRADESC ou de leur coopérative, puis 5 ans après la fin de cette participation.", "Suppression ou anonymisation."],
          ["Parcelles, cultures et photos", "Même durée que la fiche du producteur concerné.", "Suppression."],
          ["Comptes des utilisateurs", "Tant que le compte est actif. Un compte désactivé est supprimé après 12 mois.", "Suppression ; le journal garde seulement l'action."],
          ["Cotisations, ventes, crédits et charges", "10 ans à compter de l'opération, pour les besoins de la comptabilité et des contrôles.", "Suppression ou archivage."],
          ["Réunions, procès-verbaux et documents", "Tant que la coopérative en a besoin, et 10 ans pour les procès-verbaux.", "Suppression ou archivage."],
          ["Journal des actions et traces de sécurité", "3 ans, car il sert à la sécurité et à prouver ce qui a été fait.", "Suppression."],
          ["Sauvegardes", "Conservées 30 jours.", "Remplacées par les plus récentes."],
          ["Codes de connexion reçus par e-mail", "Valables 10 minutes seulement.", "Effacés."],
          ["Session de connexion", "15 minutes d'activité, renouvelées pendant 7 jours au plus.", "Déconnexion automatique."],
        ],
      },
    },
    {
      id: "securite",
      title: "Comment sont-elles protégées ?",
      items: [
        "Connexion par adresse e-mail et mot de passe, puis code de vérification reçu par e-mail. Les mots de passe sont stockés sous une forme irréversible, jamais en clair.",
        "Échanges chiffrés (HTTPS) entre votre navigateur et la plateforme.",
        "Session protégée par un cookie sécurisé que le navigateur ne laisse pas lire aux scripts, avec protection contre les demandes frauduleuses.",
        "Verrouillage temporaire après plusieurs échecs (le code de vérification est bloqué après 5 essais), limitation du nombre de requêtes, et déconnexion forcée possible d'un appareil.",
        "Droits d'accès par rôle et par coopérative ; actions sensibles enregistrées.",
        "Sauvegardes de la base de données.",
      ],
      paragraphs: [
        "Aucun système n'est parfait : si une atteinte à vos données survenait, le CRADESC en serait informé immédiatement et, lorsque la loi le prévoit, la CDP et les personnes concernées le seraient dans un délai de 72 heures.",
      ],
    },
    {
      id: "cookies",
      title: "Cookies et stockage dans votre navigateur",
      paragraphs: [
        "La plateforme n'utilise aucun cookie publicitaire ni outil de mesure d'audience. Elle ne dépose que ce qui est nécessaire à son fonctionnement :",
      ],
      items: [
        "Un cookie de session sécurisé (nom : mbd_refresh), qui vous garde connecté. Il expire à la déconnexion ou au bout de 7 jours.",
        "La langue choisie (français ou wolof), gardée dans votre navigateur sans limite de durée, jusqu'à ce que vous la changiez.",
        "Pendant la période de construction du site, une mention indiquant que le code d'accès a été saisi, gardée dans votre navigateur.",
      ],
    },
    {
      id: "droits",
      title: "Vos droits",
      paragraphs: [
        "Vous pouvez demander :",
      ],
      items: [
        "à savoir quelles informations sont gardées sur vous et à en recevoir une copie ;",
        "à faire corriger une information inexacte ou périmée ;",
        "à faire supprimer vos informations, lorsque la loi le permet ;",
        "à vous opposer à leur utilisation pour un motif légitime.",
      ],
    },
    {
      id: "exercer",
      title: "Comment exercer vos droits",
      paragraphs: [
        "Écrivez au CRADESC, en indiquant votre nom, votre coopérative et ce que vous demandez. Une pièce permettant de vous reconnaître peut vous être demandée, pour éviter qu'une autre personne ne reçoive vos informations. Vous recevez une réponse dans un délai d'un mois au plus ; la demande est gratuite.",
        "Si vous estimez que vos droits ne sont pas respectés, vous pouvez aussi saisir la Commission de Protection des Données Personnelles (CDP) du Sénégal.",
      ],
    },
    {
      id: "contact",
      title: "Modifications et contact",
      paragraphs: [
        "Nous pouvons modifier cette politique, par exemple quand un nouveau module est ouvert. La date de mise à jour en haut de page indique la version en vigueur, et un changement important est annoncé aux utilisateurs de la plateforme.",
        "Pour toute question sur cette page ou sur vos données :",
      ],
    },
  ];

  /** Défilement doux vers une section, sans changer l'adresse. */
  protected go(event: Event, id: string) {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

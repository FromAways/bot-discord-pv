require('dotenv').config();
const fs = require('fs');
const path = require('path');
const CONFIG = require('./config.js');
const {
  Client,
  GatewayIntentBits,
  ActivityType,
  Partials,
  PermissionFlagsBits,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  MessageFlags,
  AuditLogEvent,
  ChannelType,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  UserSelectMenuBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  LabelBuilder,
  FileUploadBuilder,
} = require('discord.js');

const LANGUE = CONFIG.langue;
const LOCALES = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' };
if (!Object.hasOwn(LOCALES, LANGUE)) {
  console.error(`config.js, langue : fr / en / es`);
  process.exit(1);
}
const LOCALE = LOCALES[LANGUE];
const TEXTS = LANGUE === 'fr' ? {} : JSON.parse(fs.readFileSync(path.join(__dirname, 'langues', `${LANGUE}.json`), 'utf8'));

function tr(text, ...values) {
  return (TEXTS[text] ?? text).replace(/\{(\d+)\}/g, (m, k) => (k < values.length ? String(values[k]) : m));
}

const TOKEN = process.env.DISCORD_TOKEN;
const SCAN_INTERVAL = Math.max(1, Number(CONFIG.minutesVerifSoutien) || 5) * 60 * 1000;

if (!TOKEN) {
  console.error(tr('Token manquant'));
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildExpressions,
    GatewayIntentBits.GuildInvites,
  ],
  partials: [Partials.GuildMember, Partials.Message, Partials.Channel],
  presence: { status: CONFIG.statut.etat },
});

client.setMaxListeners(30);

const CONFIG_FILE = path.join(__dirname, 'config.json');
let guildConfigs = {};
try {
  guildConfigs = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
} catch {
  guildConfigs = {};
}
function saveConfigs() {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(guildConfigs, null, 2));
}

const CONFIG_KEYS = {
  prefix: { group: tr('Général'), type: 'text', def: CONFIG.prefixe, label: tr('Préfixe des commandes') },
  couleur: { group: tr('Général'), type: 'color', def: null, label: tr('Couleur des embeds (vide = sans couleur)') },
  pied_de_page: { group: tr('Général'), type: 'text', def: '✦ {server} • {date}', label: tr('Bas des embeds ({server}, {date})') },

  soutien_role: { group: tr('Soutien'), type: 'role', def: null, label: tr('Rôle soutien') },
  soutien_statut: { group: tr('Soutien'), type: 'text', def: '', label: tr('Texte à mettre en statut') },
  soutien_tag: { group: tr('Soutien'), type: 'id', def: null, label: tr('ID du serveur dont le tag compte') },
  soutien_boost: { group: tr('Soutien'), type: 'bool', def: true, label: tr('Les boosters ont le rôle') },
  soutien_retrait: { group: tr('Soutien'), type: 'bool', def: true, label: tr('Retirer le rôle si plus de statut/tag/boost') },
  soutien_avantages: { group: tr('Soutien'), type: 'text', def: tr('Accès aux giveaways, Rôle perso'), label: tr('Avantages (séparés par des virgules)') },
  soutien_emoji: { group: tr('Soutien'), type: 'text', def: '', label: tr('Emoji des panneaux soutien et rôle perso') },

  autorole: { group: tr('Arrivées'), type: 'role', def: null, label: tr('Rôle donné à l\'arrivée') },
  ghostping: { group: tr('Arrivées'), type: 'channels', def: [], label: tr('Salons du ghost ping') },
  bienvenue_salon: { group: tr('Arrivées'), type: 'channel', def: null, label: tr('Salon du message de bienvenue') },
  bienvenue_info: { group: tr('Arrivées'), type: 'channel', def: null, label: tr('Salon conseillé ({info})') },
  bienvenue_message: {
    group: tr('Arrivées'),
    type: 'text',
    def: tr("Bienvenue {user} sur `{server}`\n\n> Tu es notre `{count}`ème membre !\n> N'hésite pas à aller voir le salon {info} !"),
    label: tr('Message de bienvenue'),
  },

  invite_arrivee: {
    group: tr('Invitations'),
    type: 'text',
    def: tr('{user} a rejoint le serveur ! Il a été invité par {inviter} qui a maintenant **{invites} invitations**. Nous sommes désormais **{count} membres** sur **{server}**'),
    label: tr('Message d\'arrivée (logs-invites)'),
  },
  invite_lien: {
    group: tr('Invitations'),
    type: 'text',
    def: tr('{user} a rejoint le serveur via **{inviter}** ! Nous sommes désormais **{count} membres** sur **{server}**'),
    label: tr('Arrivée par le lien perso'),
  },
  invite_inconnu: {
    group: tr('Invitations'),
    type: 'text',
    def: tr('{user} a rejoint le serveur ! Nous sommes désormais **{count} membres** sur **{server}**'),
    label: tr('Arrivée sans invitation connue'),
  },
  invite_depart: {
    group: tr('Invitations'),
    type: 'text',
    def: '',
    label: tr('Message de départ (logs-invites, vide = rien)'),
  },

  invite_roles: { group: tr('Invitations'), type: 'bool', def: false, label: tr('Rôles gagnés avec les invitations') },
  invite_roles_cumul: { group: tr('Invitations'), type: 'bool', def: true, label: tr('Garder tous les paliers (sinon seulement le plus haut)') },
  invite_roles_retrait: { group: tr('Invitations'), type: 'bool', def: true, label: tr('Retirer le rôle si les invitations baissent') },

  ticket_categorie: { group: 'Tickets', type: 'category', def: null, label: tr('Catégorie des tickets') },
  ticket_titre: { group: 'Tickets', type: 'text', def: tr('Support'), label: tr('Titre du panneau') },
  ticket_message: { group: 'Tickets', type: 'text', def: tr('Clique sur le bouton pour ouvrir un ticket.'), label: tr('Texte du panneau') },
  ticket_bouton: { group: 'Tickets', type: 'text', def: tr('Ouvrir un ticket'), label: tr('Texte du bouton') },
  ticket_bienvenue: {
    group: 'Tickets',
    type: 'text',
    def: tr('Bienvenue {user}, explique ta demande ici.\nUn membre du staff va te répondre.'),
    label: tr('Message dans le ticket'),
  },

  confession_salon: { group: tr('Confessions'), type: 'channel', def: null, label: tr('Salon où arrivent les confessions') },
  confession_titre: { group: tr('Confessions'), type: 'text', def: tr('Confessions'), label: tr('Titre du panneau') },
  confession_message: {
    group: tr('Confessions'),
    type: 'text',
    def: tr('Clique pour envoyer une confession. Tu choisiras si elle est anonyme ou non.'),
    label: tr('Texte du panneau'),
  },
  confession_bouton: { group: tr('Confessions'), type: 'text', def: tr('Envoyer une confession'), label: tr('Texte du bouton') },
  confession_emoji: { group: tr('Confessions'), type: 'text', def: '💭', label: tr('Emoji du bouton') },
  confession_fil: { group: tr('Confessions'), type: 'text', def: tr('Commentez la confession ici !'), label: tr('Nom du fil de commentaires') },
  confession_bas: { group: tr('Confessions'), type: 'bool', def: false, label: tr('Remettre le panneau en bas après chaque confession') },

  logs_categorie: { group: 'Logs', type: 'category', def: null, label: tr('Catégorie des logs') },

  gw_emoji: { group: tr('Giveaways'), type: 'text', def: '🎉', label: tr('Emoji des giveaways') },

  rolemenu_titre: { group: tr('Menu de rôles'), type: 'text', def: tr('Choisis tes rôles'), label: tr('Titre') },
  rolemenu_message: {
    group: tr('Menu de rôles'),
    type: 'text',
    def: tr('Sélectionne un rôle dans le menu pour **l\'ajouter**.\nSélectionne-le à nouveau pour **le retirer**.'),
    label: tr('Texte'),
  },
  rolemenu_placeholder: { group: tr('Menu de rôles'), type: 'text', def: tr('Choisis tes rôles...'), label: tr('Texte du menu') },
  rolemenu_emoji: { group: tr('Menu de rôles'), type: 'text', def: '', label: tr('Emoji (titre et options)') },

  roleperso_ancre: { group: tr('Rôle perso'), type: 'role', def: null, label: tr('Rôles perso placés juste au-dessus de ce rôle (vide = rôle soutien)') },
  roleperso_categorie: { group: tr('Rôle perso'), type: 'category', def: null, label: tr('Catégorie des salons de création (vide = celle du panneau)') },
  roleperso_delai: { group: tr('Rôle perso'), type: 'number', def: 5, label: tr('Jours sans soutien avant suppression du rôle perso') },
  roleperso_titre: { group: tr('Rôle perso'), type: 'text', def: tr('Rôle perso'), label: tr('Titre du panneau') },
  roleperso_message: {
    group: tr('Rôle perso'),
    type: 'text',
    def: tr('Réservé aux **soutiens**.\nCrée ton propre rôle avec ton nom, ta couleur (dégradé possible) et un emoji du serveur.\n\n> Si tu perds le rôle soutien, ton rôle perso est retiré.\n> Tu le récupères dès que tu redeviens soutien.\n> Sans soutien pendant **{delai} jours**, il est supprimé.'),
    label: tr('Texte du panneau ({delai} = jours)'),
  },
};

function cfg(guildId, key) {
  const v = guildConfigs[guildId]?.[key];
  return v === undefined ? CONFIG_KEYS[key].def : v;
}

function setCfg(guildId, key, value) {
  guildConfigs[guildId] ??= {};
  if (value === undefined) delete guildConfigs[guildId][key];
  else guildConfigs[guildId][key] = value;
  saveConfigs();
}

function color(guildId) {
  const c = cfg(guildId, 'couleur');
  return c ? parseInt(c, 16) : null;
}

function quote(text) {
  return String(text)
    .split('\n')
    .map((l) => (!l.trim() || /^(>|-# |#{1,3} |\*\*[^*]+\*\*:?$)/.test(l) ? l : `> ${l}`))
    .join('\n');
}

function footerText(guildId, date = new Date().toLocaleDateString(LOCALE)) {
  const server = client.guilds.cache.get(guildId)?.name ?? '';
  return fill(cfg(guildId, 'pied_de_page') || '', { server, date }).trim().slice(0, 1000);
}

function mk(guildId, text, title) {
  const e = new EmbedBuilder().setColor(color(guildId));
  if (title) e.setTitle(title);
  if (text) e.setDescription(quote(text).slice(0, 4000));
  const footer = footerText(guildId);
  if (footer) e.setFooter({ text: footer });
  return e;
}

function box({ content, embeds = [], components = [], flags = 0, allowedMentions, ...rest }) {
  const container = new ContainerBuilder();
  for (const { data } of embeds) {
    if (data.color != null) container.setAccentColor(data.color);
    if (data.image) {
      container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(data.image.url)));
    }
    const parts = [data.title && `## ${data.title}`, data.description?.slice(0, 3400), data.footer && `\n${data.footer.text}`];
    const text = parts.filter(Boolean).join('\n');
    if (text) container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text));
  }
  if (components.length) container.addActionRowComponents(...components);
  return {
    ...rest,
    components: content ? [new TextDisplayBuilder().setContent(content), container] : [container],
    flags: flags | MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [], ...allowedMentions },
  };
}

const boxEdit = (payload) => ({ ...box(payload), content: null, embeds: [] });

function buttonEmoji(raw) {
  const s = String(raw || '').trim();
  const id = /^<a?:\w+:(\d+)>$/.exec(s)?.[1];
  if (id) return client.emojis.cache.has(id) ? s : null;
  return /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]*$/u.test(s) ? s : null;
}

function say(msg, text, title) {
  return msg.reply({ embeds: [mk(msg.guild.id, text, title)], allowedMentions: { parse: [], repliedUser: false } });
}

function fill(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
}

function hasStatusText(guildId, presence) {
  const text = String(cfg(guildId, 'soutien_statut') || '').toLowerCase();
  if (!text || !presence?.activities) return false;
  return presence.activities.some(
    (a) => a.type === ActivityType.Custom && (a.state || '').toLowerCase().includes(text)
  );
}

function tagName(guildId) {
  const id = cfg(guildId, 'soutien_tag');
  const saved = guildConfigs[guildId]?.soutien_tag_nom;
  if (saved?.id === id) return saved.nom;
  return client.guilds.cache.get(id)?.name ?? null;
}

function hasServerTag(guildId, user) {
  const tagGuild = cfg(guildId, 'soutien_tag');
  const pg = user?.primaryGuild;
  return Boolean(tagGuild && pg?.identityEnabled && pg.identityGuildId === tagGuild);
}

function roleProblem(role) {
  if (role.id === role.guild.id || role.managed) return tr('{0} est géré par Discord, il ne peut pas être donné. Choisis un rôle normal.', role.name);
  if (role.editable) return null;
  if (!role.guild.members.me?.permissions?.has(PermissionFlagsBits.ManageRoles)) return tr('Il manque au bot la permission Gérer les rôles.');
  return tr('Le rôle {0} est au-dessus de celui du bot. Mets le rôle du bot plus haut dans la liste des rôles.', role.name);
}

const roleWarned = new Map();
function warnRole(guild, text) {
  if (roleWarned.get(guild.id) === text) return;
  roleWarned.set(guild.id, text);
  console.error(tr('Role soutien impossible sur {0} : {1}', guild.name, text));
}

async function checkMember(member, presence, force = false) {
  if (!member || member.user?.bot) return;
  const gid = member.guild.id;
  const roleId = cfg(gid, 'soutien_role');
  const role = roleId && member.guild.roles.cache.get(roleId);
  if (!role) return;

  const p = presence ?? member.presence;
  const booster = cfg(gid, 'soutien_boost') && Boolean(member.premiumSinceTimestamp);
  const ok = hasStatusText(gid, p) || hasServerTag(gid, member.user) || booster;
  const hasRole = member.roles.cache.has(roleId);
  if (ok === hasRole) return;

  const problem = roleProblem(role);
  if (problem) {
    if (ok) warnRole(member.guild, problem);
    return { problem };
  }
  roleWarned.delete(gid);

  try {
    if (ok && !hasRole) {
      await member.roles.add(role, booster ? 'Booster' : tr('Statut ou tag'));
      console.log(tr('Role donne: {0}', member.user.tag));
      return { added: true };
    } else if (!ok && hasRole && cfg(gid, 'soutien_retrait')) {
      if (!force && (!p?.status || p.status === 'offline')) return;
      await member.roles.remove(role, tr('Plus de statut ni tag'));
      console.log(tr('Role retire: {0}', member.user.tag));
      return { removed: true };
    }
  } catch (e) {
    console.error(tr('Erreur role: {0} ({1})', member.user.tag, e.message));
    return { problem: e.message };
  }
}

async function scanGuild(guild) {
  const result = { added: 0, removed: 0, problem: null };
  const members = await guild.members.fetch({ withPresences: true });
  for (const member of members.values()) {
    const r = await checkMember(member);
    if (r?.added) result.added++;
    if (r?.removed) result.removed++;
    if (r?.problem) result.problem = r.problem;
  }
  return result;
}

async function scanAll() {
  for (const guild of client.guilds.cache.values()) {
    if (!guild.roles.cache.has(cfg(guild.id, 'soutien_role'))) continue;
    await scanGuild(guild).catch(() => console.error(tr('Scan echoue')));
  }
}

client.once('clientReady', async () => {
  console.log(tr('Bot connecte'));
  setInterval(checkGiveaways, 10 * 1000);
  enforceBlacklist();
  checkGiveaways();
  await scanAll();
  setInterval(scanAll, SCAN_INTERVAL);
});

client.on('guildMemberAdd', async (member) => {
  if (member.user.bot || isRaidActive(member.guild.id)) return;

  const autoId = cfg(member.guild.id, 'autorole');
  const auto = autoId && member.guild.roles.cache.get(autoId);
  if (auto) {
    await member.roles.add(auto, tr('Role automatique')).catch(() => console.error(tr('Erreur autorole: {0}', member.user.tag)));
  }

  for (const id of cfg(member.guild.id, 'ghostping') || []) {
    const ch = member.guild.channels.cache.get(id);
    if (!ch?.isTextBased()) continue;
    const m = await ch.send(`<@${member.id}>`).catch(() => null);
    if (m) m.delete().catch(() => {});
  }
});

const GW_FILE = path.join(__dirname, 'giveaways.json');
let giveaways = {};
try {
  giveaways = JSON.parse(fs.readFileSync(GW_FILE, 'utf8'));
} catch {
  giveaways = {};
}
function saveGiveaways() {
  fs.writeFileSync(GW_FILE, JSON.stringify(giveaways, null, 2));
}

function gwPayload(g) {
  const end = Math.floor(g.endAt / 1000);
  const emoji = cfg(g.guildId, 'gw_emoji');
  const winners = g.ended ? g.winnerIds.map((id) => `<@${id}>`).join(', ') || tr('aucun') : g.winners;
  const lines = [
    tr('> **Prix :** {0}', g.prize),
    tr('> **{0} :** <t:{1}:R> (<t:{1}:f>)', g.ended ? tr('Terminé') : tr('Fin'), end),
    tr('> **Gagnants :** {0}', winners),
    tr('> **Participants :** {0}', g.participants.length),
    g.roleId ? tr('> **Rôle requis :** <@&{0}>', g.roleId) : null,
    tr('> **Organisé par :** <@{0}>', g.hostId),
  ].filter(Boolean);

  const embed = mk(g.guildId, lines.join('\n'), tr('{0}Giveaway', emoji ? `${emoji} ` : ''));
  const footer = footerText(g.guildId, new Date(g.createdAt || Date.now()).toLocaleDateString(LOCALE));
  embed.setFooter(footer ? { text: footer } : null);

  const button = new ButtonBuilder()
    .setCustomId('gw_join')
    .setLabel(g.ended ? tr('Terminé') : tr('Participer'))
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(g.ended);
  const icon = buttonEmoji(emoji);
  if (icon) button.setEmoji(icon);
  return { embeds: [embed], components: [new ActionRowBuilder().addComponents(button)] };
}

function pickRandom(arr, n) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

async function validParticipants(g) {
  const guild = client.guilds.cache.get(g.guildId);
  if (!guild) return [];
  const out = [];
  for (const uid of g.participants) {
    const m = await guild.members.fetch(uid).catch(() => null);
    if (m && (!g.roleId || m.roles.cache.has(g.roleId))) out.push(uid);
  }
  return out;
}

async function getGwMessage(g, id) {
  const ch = await client.channels.fetch(g.channelId).catch(() => null);
  return ch ? ch.messages.fetch(id).catch(() => null) : null;
}

async function dmWinners(g, ids) {
  const guild = client.guilds.cache.get(g.guildId);
  for (const id of ids) {
    const user = await client.users.fetch(id).catch(() => null);
    if (!user) continue;
    const embed = mk(g.guildId, tr('{0} Tu as gagné **{1}** sur **{2}**', cfg(g.guildId, 'gw_emoji') || '', g.prize, guild?.name ?? tr('le serveur')));
    await user.send({ embeds: [embed] }).catch(() => {});
  }
}

const ending = new Set();
async function endGiveaway(id) {
  const g = giveaways[id];
  if (!g || g.ended || ending.has(id)) return;
  ending.add(id);

  g.winnerIds = pickRandom(await validParticipants(g), g.winners);
  g.ended = true;
  saveGiveaways();
  ending.delete(id);
  dmWinners(g, g.winnerIds);

  const msg = await getGwMessage(g, id);
  if (!msg) return;
  await msg.edit(boxEdit(gwPayload(g))).catch(() => {});
  const mentions = g.winnerIds.map((u) => `<@${u}>`).join(', ');
  await msg
    .reply({
      content: mentions || undefined,
      embeds: [
        mk(g.guildId, mentions ? tr('Félicitations {0}, tu remportes **{1}**', mentions, g.prize) : tr('Aucun gagnant valide')),
      ],
    })
    .catch(() => {});
}

async function checkGiveaways() {
  const now = Date.now();
  for (const [id, g] of Object.entries(giveaways)) {
    if (!g.ended && g.endAt <= now) await endGiveaway(id);
  }
}

client.on('interactionCreate', async (i) => {
  if (!i.isButton() || i.customId !== 'gw_join') return;
  const g = giveaways[i.message.id];
  if (!g || g.ended) {
    return i.reply({ embeds: [mk(i.guildId, tr('Giveaway terminé'))], flags: MessageFlags.Ephemeral }).catch(() => {});
  }

  if (g.roleId) {
    const roles = i.member?.roles;
    const has = Array.isArray(roles) ? roles.includes(g.roleId) : roles?.cache.has(g.roleId);
    if (!has) {
      return i
        .reply({ embeds: [mk(i.guildId, tr('Rôle requis : <@&{0}>', g.roleId))], flags: MessageFlags.Ephemeral })
        .catch(() => {});
    }
  }

  const idx = g.participants.indexOf(i.user.id);
  let text;
  if (idx === -1) {
    g.participants.push(i.user.id);
    text = tr('Participation enregistrée');
  } else {
    g.participants.splice(idx, 1);
    text = tr('Participation retirée');
  }
  saveGiveaways();

  try {
    await i.update(boxEdit(gwPayload(g)));
    await i.followUp({ embeds: [mk(i.guildId, text)], flags: MessageFlags.Ephemeral });
  } catch {
    console.error(tr('Erreur giveaway'));
  }
});

client.on('presenceUpdate', async (_old, presence) => {
  if (!presence?.guild) return;
  const member =
    presence.member ?? (await presence.guild.members.fetch(presence.userId).catch(() => null));
  await checkMember(member, presence);
});

client.on('userUpdate', async (_old, user) => {
  for (const guild of client.guilds.cache.values()) {
    if (!guild.roles.cache.has(cfg(guild.id, 'soutien_role'))) continue;
    const member = await guild.members.fetch(user.id).catch(() => null);
    await checkMember(member);
  }
});

client.on('guildMemberUpdate', async (oldM, member) => {
  const stoppedBoost = !oldM.partial && Boolean(oldM.premiumSinceTimestamp) && !member.premiumSinceTimestamp;
  await checkMember(member, undefined, stoppedBoost);
});

function ticketName(user) {
  const n = user.username.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 90);
  return n || `ticket-${user.id}`;
}

const openingTickets = new Set();

function findTicket(guild, userId) {
  return guild.channels.cache.find((c) => c.topic === `ticket:${userId}`);
}

const eph = (guildId, text) => ({ embeds: [mk(guildId, text)], flags: MessageFlags.Ephemeral });

client.on('interactionCreate', async (i) => {
  if (!i.isButton() || !i.guild) return;

  if (i.customId === 'ticket_open') {
    const existing = findTicket(i.guild, i.user.id);
    if (existing || openingTickets.has(i.user.id)) {
      if (!existing) return i.deferUpdate().catch(() => {});
      return i.reply(eph(i.guildId, tr('Ticket déjà ouvert : {0}', existing))).catch(() => {});
    }
    const category = i.guild.channels.cache.get(cfg(i.guildId, 'ticket_categorie'));
    if (!category) {
      return i.reply(eph(i.guildId, tr('Catégorie des tickets non configurée'))).catch(() => {});
    }

    openingTickets.add(i.user.id);
    await i.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    try {
      const overwrites = category.permissionOverwrites.cache.map((o) => ({
        id: o.id,
        type: o.type,
        allow: o.allow,
        deny: o.deny,
      }));
      overwrites.push(
        { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: i.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks,
          ],
        },
        {
          id: client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ManageChannels,
          ],
        }
      );
      const merged = [...new Map(overwrites.map((o) => [o.id, o])).values()];

      const channel = await i.guild.channels.create({
        name: ticketName(i.user),
        parent: category.id,
        topic: `ticket:${i.user.id}`,
        permissionOverwrites: merged,
        reason: tr('Ticket de {0}', i.user.tag),
      });

      const embed = mk(
        i.guildId,
        fill(cfg(i.guildId, 'ticket_bienvenue'), { user: `${i.user}`, pseudo: i.user.username, server: i.guild.name }),
        'Ticket'
      );
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ticket_close').setLabel(tr('Fermer')).setStyle(ButtonStyle.Secondary)
      );
      await channel.send(box({ content: `${i.user}`, embeds: [embed], components: [row], allowedMentions: { users: [i.user.id] } }));
      await i.editReply({ embeds: [mk(i.guildId, tr('Ticket créé : {0}', channel))] }).catch(() => {});
      console.log(tr('Ticket ouvert: {0}', i.user.tag));
      sendLog(i.guild, 'tickets', tr('Ticket ouvert'), [tr('> **Membre :** {0}', i.user), tr('> **Salon :** {0}', channel)], i.user);
    } catch {
      console.error(tr('Erreur ticket: {0}', i.user.tag));
      await i.editReply({ embeds: [mk(i.guildId, tr('Erreur lors de la création du ticket'))] }).catch(() => {});
    } finally {
      openingTickets.delete(i.user.id);
    }
    return;
  }

  if (i.customId === 'ticket_close') {
    const ch = i.channel;
    if (!ch?.topic?.startsWith('ticket:')) return;
    const owner = ch.topic.slice(7) === i.user.id;
    const staff = i.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
    if (!owner && !staff) {
      return i.reply(eph(i.guildId, tr('Permission refusée'))).catch(() => {});
    }
    await i.reply({ embeds: [mk(i.guildId, tr('Fermeture du ticket...'))] }).catch(() => {});
    sendLog(
      i.guild,
      'tickets',
      tr('Ticket fermé'),
      [tr('> **Ticket de :** <@{0}>', ch.topic.slice(7)), tr('> **Salon :** {0}', ch.name), tr('> **Fermé par :** {0}', i.user)],
      i.user
    );
    setTimeout(() => ch.delete(tr('Ticket fermé par {0}', i.user.tag)).catch(() => {}), 3000);
  }
});

const BL_FILE = path.join(__dirname, 'blacklist.json');
let blacklist = {};
try {
  blacklist = JSON.parse(fs.readFileSync(BL_FILE, 'utf8'));
} catch {
  blacklist = {};
}
function saveBlacklist() {
  fs.writeFileSync(BL_FILE, JSON.stringify(blacklist, null, 2));
}
function isBlacklisted(guildId, userId) {
  return Boolean(blacklist[guildId]?.[userId]);
}

async function enforceBlacklist() {
  for (const [guildId, list] of Object.entries(blacklist)) {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) continue;
    const bans = await guild.bans.fetch().catch(() => null);
    if (!bans) continue;
    for (const id of Object.keys(list)) {
      if (!bans.has(id)) await guild.bans.create(id, { reason: 'Blacklist' }).catch(() => {});
    }
  }
}

client.on('guildBanRemove', async (ban) => {
  if (!isBlacklisted(ban.guild.id, ban.user.id)) return;
  await ban.guild.bans.create(ban.user.id, { reason: 'Blacklist' }).catch(() => {});
  console.log(tr('Blacklist reban: {0}', ban.user.tag));
});

client.on('guildMemberAdd', async (member) => {
  if (!isBlacklisted(member.guild.id, member.id)) return;
  await member.ban({ reason: 'Blacklist' }).catch(() => {});
});

function welcomeText(member) {
  const gid = member.guild.id;
  const info = cfg(gid, 'bienvenue_info');
  return fill(cfg(gid, 'bienvenue_message'), {
    user: `${member}`,
    pseudo: member.user.username,
    server: member.guild.name,
    count: member.guild.memberCount,
    info: info ? `<#${info}>` : '',
  });
}

async function sendWelcome(member) {
  const ch = member.guild.channels.cache.get(cfg(member.guild.id, 'bienvenue_salon'));
  if (!ch?.isTextBased()) return;
  await ch.send({ content: welcomeText(member), allowedMentions: { users: [member.id] } }).catch(() => {});
}

client.on('guildMemberAdd', async (member) => {
  if (member.user.bot || isRaidActive(member.guild.id) || isBlacklisted(member.guild.id, member.id)) return;
  await sendWelcome(member);
});

const INV_FILE = path.join(__dirname, 'invites.json');
let invData = {};
try {
  invData = JSON.parse(fs.readFileSync(INV_FILE, 'utf8'));
} catch {
  invData = {};
}
function saveInvData() {
  fs.writeFileSync(INV_FILE, JSON.stringify(invData, null, 2));
}
function guildInv(guildId) {
  return (invData[guildId] ??= { members: {}, counts: {} });
}
function invCount(guildId, userId) {
  return (guildInv(guildId).counts[userId] ??= { joins: 0, leaves: 0 });
}

const inviteCache = new Map();

async function cacheInvites(guild) {
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) return null;
  const codes = new Map(invites.map((i) => [i.code, { uses: i.uses ?? 0, inviterId: i.inviterId, maxUses: i.maxUses }]));
  const vanity = guild.vanityURLCode ? (await guild.fetchVanityData().catch(() => null))?.uses ?? 0 : 0;
  const entry = { codes, vanity };
  inviteCache.set(guild.id, entry);
  return entry;
}

client.once('clientReady', async () => {
  for (const guild of client.guilds.cache.values()) await cacheInvites(guild);
});

client.on('inviteCreate', (inv) => {
  const c = inviteCache.get(inv.guild?.id);
  if (c) c.codes.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviterId, maxUses: inv.maxUses });
});
client.on('inviteDelete', () => {});

const inviteQueue = new Map();
function findInviter(guild) {
  const prev = inviteQueue.get(guild.id) || Promise.resolve();
  const next = prev.then(() => findInviterNow(guild)).catch(() => null);
  inviteQueue.set(guild.id, next);
  return next;
}

async function findInviterNow(guild) {
  const known = inviteCache.get(guild.id);
  const invites = await guild.invites.fetch({ cache: false }).catch(() => null);
  if (!invites) return null;
  if (!known) {
    await cacheInvites(guild);
    return null;
  }

  for (const inv of invites.values()) {
    const old = known.codes.get(inv.code);
    const oldUses = old?.uses ?? 0;
    if ((inv.uses ?? 0) > oldUses) {
      known.codes.set(inv.code, { uses: oldUses + 1, inviterId: inv.inviterId });
      return { type: 'code', code: inv.code, inviterId: inv.inviterId };
    }
  }

  for (const [code, old] of known.codes) {
    if (!invites.has(code)) {
      known.codes.delete(code);
      if (old.maxUses && old.uses + 1 >= old.maxUses) return { type: 'code', code, inviterId: old.inviterId };
    }
  }

  if (guild.vanityURLCode) {
    const uses = (await guild.fetchVanityData().catch(() => null))?.uses ?? 0;
    if (uses > known.vanity) {
      known.vanity += 1;
      return { type: 'vanity', code: guild.vanityURLCode };
    }
  }

  await cacheInvites(guild);
  return null;
}

client.on('guildMemberAdd', async (member) => {
  const guild = member.guild;
  const found = await findInviter(guild);
  const data = guildInv(guild.id);

  let inviter = tr('inconnu');
  let invites = 0;
  let template = 'invite_inconnu';
  if (found?.type === 'code' && found.inviterId) {
    data.members[member.id] = found.inviterId;
    const c = invCount(guild.id, found.inviterId);
    c.joins++;
    inviter = `<@${found.inviterId}>`;
    invites = c.joins - c.leaves;
    template = 'invite_arrivee';
  } else if (found?.type === 'vanity') {
    data.members[member.id] = 'vanity';
    inviter = `discord.gg/${found.code}`;
    template = 'invite_lien';
  } else {
    data.members[member.id] = null;
  }
  saveInvData();
  if (found?.inviterId) applyInviteRewards(guild, found.inviterId);

  if (!cfg(guild.id, template)) return;
  sendLogText(
    guild,
    'invites',
    fill(cfg(guild.id, template), {
      user: `${member}`,
      pseudo: member.user.username,
      inviter,
      invites,
      count: guild.memberCount,
      server: guild.name,
    })
  );
});

function inviteRewards(guildId) {
  return [...(guildConfigs[guildId]?.invite_rewards || [])].sort((a, b) => a.n - b.n);
}

async function applyInviteRewards(guild, userId) {
  if (!userId || userId === 'vanity' || !cfg(guild.id, 'invite_roles')) return;
  const rewards = inviteRewards(guild.id).filter((r) => guild.roles.cache.get(r.role)?.editable);
  if (!rewards.length) return;
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member || member.user.bot) return;

  const c = invCount(guild.id, userId);
  const count = c.joins - c.leaves;
  const reached = rewards.filter((r) => count >= r.n);
  const keep = cfg(guild.id, 'invite_roles_cumul') ? reached : reached.slice(-1);
  const keepIds = new Set(keep.map((r) => r.role));

  for (const r of rewards) {
    const has = member.roles.cache.has(r.role);
    if (keepIds.has(r.role) && !has) {
      const ok = await member.roles.add(r.role, tr('{0} invitations', r.n)).then(() => true, () => false);
      if (ok) {
        sendLogText(guild, 'invites', tr('{0} a gagné le rôle <@&{1}> avec **{2} invitations** !', member, r.role, count));
        console.log(tr('Role invitation: {0}', member.user.tag));
      }
    } else if (!keepIds.has(r.role) && has) {
      const lost = count < r.n;
      if (lost && !cfg(guild.id, 'invite_roles_retrait')) continue;
      await member.roles.remove(r.role, tr('Palier d\'invitations')).catch(() => {});
    }
  }
}

async function syncInviteRewards(guild) {
  for (const userId of Object.keys(guildInv(guild.id).counts)) {
    await applyInviteRewards(guild, userId);
  }
}

async function sendLogText(guild, type, content) {
  const id = logChannels[guild.id]?.[type];
  const ch = id && guild.channels.cache.get(id);
  if (!ch) return;
  await ch.send({ content, allowedMentions: { parse: [] } }).catch(() => {});
}

client.on('guildMemberRemove', async (member) => {
  const data = guildInv(member.guild.id);
  const inviterId = data.members[member.id];
  let inviter = tr('inconnu');
  let invites = 0;
  if (inviterId === 'vanity') {
    inviter = tr('le lien perso');
  } else if (inviterId) {
    const c = invCount(member.guild.id, inviterId);
    c.leaves++;
    inviter = `<@${inviterId}>`;
    invites = c.joins - c.leaves;
  }
  delete data.members[member.id];
  saveInvData();
  if (inviterId && inviterId !== 'vanity') applyInviteRewards(member.guild, inviterId);

  if (!cfg(member.guild.id, 'invite_depart')) return;
  sendLogText(
    member.guild,
    'invites',
    fill(cfg(member.guild.id, 'invite_depart'), {
      user: `${member.user}`,
      pseudo: member.user.username,
      inviter,
      invites,
      count: member.guild.memberCount,
      server: member.guild.name,
    })
  );
});

const RAID = {
  joinLimit: 8,
  joinWindow: 10 * 1000,
  raidDuration: 10 * 60 * 1000,
  spamLimit: 6,
  spamWindow: 5 * 1000,
  mentionLimit: 5,
  muteDuration: 10 * 60 * 1000,
  nukeLimit: 3,
  nukeWindow: 15 * 1000,
};

const AR_FILE = path.join(__dirname, 'antiraid.json');
let arConfig = {};
try {
  arConfig = JSON.parse(fs.readFileSync(AR_FILE, 'utf8'));
} catch {
  arConfig = {};
}
function saveArConfig() {
  fs.writeFileSync(AR_FILE, JSON.stringify(arConfig, null, 2));
}
function getAr(guildId) {
  return (arConfig[guildId] ??= { enabled: true, antilink: true, whitelist: [] });
}

const raidUntil = new Map();
const recentJoins = new Map();
const spamTracker = new Map();
const nukeTracker = new Map();

function isRaidActive(guildId) {
  return (raidUntil.get(guildId) || 0) > Date.now();
}

function setRaid(guild, on, by) {
  if (on) raidUntil.set(guild.id, Date.now() + RAID.raidDuration);
  else raidUntil.delete(guild.id);
  sendLog(guild, 'antiraid', on ? tr('Mode raid activé') : tr('Mode raid désactivé'), [
    on ? tr('> **Fin :** {0}', ts(Date.now() + RAID.raidDuration)) : null,
    on ? tr('Les nouveaux membres sont expulsés.') : null,
    by ? tr('> **Par :** {0}', by) : tr('> **Par :** automatique'),
  ]);
  console.log(on ? tr('Mode raid ON') : tr('Mode raid OFF'));
}

function isImmune(member) {
  if (!member) return false;
  return (
    member.id === member.guild.ownerId ||
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageMessages) ||
    getAr(member.guild.id).whitelist.includes(member.id)
  );
}

function pushHit(map, key, windowMs) {
  const now = Date.now();
  const list = (map.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  map.set(key, list);
  return list.length;
}

client.on('guildMemberAdd', async (member) => {
  const guild = member.guild;
  if (!getAr(guild.id).enabled || isBlacklisted(guild.id, member.id)) return;

  if (isRaidActive(guild.id)) {
    await member.kick('Anti-raid').catch(() => {});
    sendLog(guild, 'antiraid', tr('Membre expulsé (raid)'), [tr('> **Membre :** {0}', member.user)], member.user);
    return;
  }

  const count = pushHit(recentJoins, guild.id, RAID.joinWindow);
  if (protectOn(guild.id, 'antijoin') && count >= RAID.joinLimit) setRaid(guild, true);
});

client.on('messageCreate', async (msg) => {
  if (msg.author.bot || !msg.guild || !msg.member) return;
  const guild = msg.guild;
  const ar = getAr(guild.id);
  if (!ar.enabled || isImmune(msg.member)) return;

  const punish = async (reason) => {
    await msg.delete().catch(() => {});
    if (msg.member.moderatable) await msg.member.timeout(RAID.muteDuration, `Anti-raid: ${reason}`).catch(() => {});
    sendLog(
      guild,
      'antiraid',
      tr('Sanction : {0}', reason),
      [tr('> **Membre :** {0}', msg.author), tr('> **Salon :** {0}', msg.channel), tr('> **Message :** {0}', cut(msg.content, 500)), tr('> **Action :** mute 10 min')],
      msg.author
    );
  };

  const mentions = msg.mentions.users.size + msg.mentions.roles.size;
  if (protectOn(guild.id, 'antimention') && (mentions >= RAID.mentionLimit || (msg.mentions.everyone && !msg.member.permissions.has(PermissionFlagsBits.MentionEveryone)))) {
    return punish(tr('mentions en masse'));
  }

  const bad = protectOn(guild.id, 'antibadword') && findBadword(guild.id, msg.content);
  if (bad) {
    await msg.delete().catch(() => {});
    sendLog(
      guild,
      'antiraid',
      tr('Mot interdit supprimé'),
      [tr('> **Membre :** {0}', msg.author), tr('> **Salon :** {0}', msg.channel), tr('> **Message :** {0}', `||${cut(msg.content, 500)}||`)],
      msg.author
    );
    return;
  }

  if (ar.antilink) {
    const bad = findLink(guild, msg.content);
    if (bad) {
      await msg.delete().catch(() => {});
      sendLog(
        guild,
        'antiraid',
        tr('Lien supprimé'),
        [tr('> **Membre :** {0}', msg.author), tr('> **Salon :** {0}', msg.channel), tr('> **Lien :** {0}', cut(bad, 300))],
        msg.author
      );
      return;
    }
  }

  const key = `${guild.id}:${msg.author.id}`;
  if (protectOn(guild.id, 'antispam') && pushHit(spamTracker, key, RAID.spamWindow) >= RAID.spamLimit) {
    spamTracker.delete(key);
    await punish('spam');
    const recent = await msg.channel.messages.fetch({ limit: 50 }).catch(() => null);
    if (recent) {
      const toDelete = recent.filter((m) => m.author.id === msg.author.id && Date.now() - m.createdTimestamp < 30000);
      await msg.channel.bulkDelete(toDelete, true).catch(() => {});
    }
  }
});

async function checkNuke(guild, auditType, targetId, label) {
  if (!getAr(guild.id).enabled || !protectOn(guild.id, 'antinuke')) return;
  const info = await getExecutor(guild, auditType, targetId);
  const executor = info?.executor;
  if (!executor || executor.id === client.user.id || executor.id === guild.ownerId) return;
  if (getAr(guild.id).whitelist.includes(executor.id)) return;

  const key = `${guild.id}:${executor.id}`;
  if (pushHit(nukeTracker, key, RAID.nukeWindow) < RAID.nukeLimit) return;
  nukeTracker.delete(key);

  const action = await sanction(guild, executor.id, 'Anti-nuke');
  sendLog(
    guild,
    'antiraid',
    tr('Anti-nuke déclenché'),
    [tr('> **Membre :** {0}', executor), tr('> **Action détectée :** {0} en masse', label), tr('> **Sanction :** {0}', action)],
    executor
  );
  console.log(`Anti-nuke: ${executor.tag}`);
}

client.on('channelDelete', (ch) => ch.guild && checkNuke(ch.guild, AuditLogEvent.ChannelDelete, ch.id, tr('suppression de salons')));
client.on('channelCreate', (ch) => ch.guild && checkNuke(ch.guild, AuditLogEvent.ChannelCreate, ch.id, tr('création de salons')));
client.on('roleDelete', (role) => checkNuke(role.guild, AuditLogEvent.RoleDelete, role.id, tr('suppression de rôles')));
client.on('guildBanAdd', (ban) => checkNuke(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id, 'bans'));
client.on('guildMemberRemove', (m) => checkNuke(m.guild, AuditLogEvent.MemberKick, m.id, tr('expulsions')));

const PROTECTS = {
  antilink: { group: tr('Messages'), def: true, admin: true, label: tr('Supprime les liens') },
  antispam: { group: tr('Messages'), def: true, admin: true, label: tr('Mute ceux qui spamment') },
  antimention: { group: tr('Messages'), def: true, admin: true, label: tr('Bloque les mentions en masse') },
  antibadword: { group: tr('Messages'), def: true, admin: true, label: tr('Supprime les mots interdits') },
  antijoin: { group: tr('Arrivées'), def: true, label: tr('Mode raid si trop d\'arrivées') },
  antibot: { group: tr('Arrivées'), def: false, label: tr('Expulse les bots ajoutés') },
  antialt: { group: tr('Arrivées'), def: false, label: tr('Expulse les comptes trop récents') },
  antinuke: { group: tr('Serveur'), def: true, label: tr('Sanctionne les actions en masse') },
  antichannel: { group: tr('Serveur'), def: false, label: tr('Annule les salons créés ou supprimés') },
  antirole: { group: tr('Serveur'), def: false, label: tr('Annule les rôles créés ou supprimés') },
  antiperm: { group: tr('Serveur'), def: false, label: tr('Annule les permissions dangereuses données') },
  antiban: { group: tr('Serveur'), def: false, label: tr('Annule les bans') },
  antikick: { group: tr('Serveur'), def: false, label: tr('Sanctionne les expulsions') },
  antiwebhook: { group: tr('Serveur'), def: false, label: tr('Supprime les webhooks créés') },
  antiserver: { group: tr('Serveur'), def: false, label: tr('Annule les changements du serveur') },
};

const DANGER_PERMS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.ManageWebhooks,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.MentionEveryone,
];
const hasDanger = (bits) => DANGER_PERMS.some((p) => (BigInt(bits) & p) === p);

function protectOn(guildId, key) {
  const ar = getAr(guildId);
  if (key === 'antilink') return ar.antilink;
  return ar.protect?.[key] ?? PROTECTS[key].def;
}

function setProtect(guildId, key, on) {
  const ar = getAr(guildId);
  if (key === 'antilink') ar.antilink = on;
  else (ar.protect ??= {})[key] = on;
}

function isTrusted(guild, userId) {
  return userId === client.user.id || userId === guild.ownerId || getAr(guild.id).whitelist.includes(userId);
}

const PUNISHES = { derank: tr('retirer les rôles'), kick: tr('expulser'), ban: tr('bannir') };

async function sanction(guild, userId, reason) {
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return tr('aucune (membre parti)');
  const mode = getAr(guild.id).punish || 'derank';
  const done = (p) => p.then(() => true, () => false);
  if (mode === 'ban' && member.bannable && (await done(member.ban({ reason })))) return tr('banni');
  if ((mode === 'kick' || member.user.bot) && member.kickable && (await done(member.kick(reason)))) return tr('expulsé');
  const keep = member.roles.cache.filter((r) => r.managed || r.id === guild.id);
  return (await done(member.roles.set(keep, reason))) ? tr('rôles retirés') : tr('aucune (rôle trop haut)');
}

const deletedItems = new Map();
function rememberDeleted(id, item) {
  deletedItems.set(id, item);
  setTimeout(() => deletedItems.delete(id), 60 * 1000).unref();
}
const roleSnapshot = (role) => ({ role, members: role.guild.members.cache.filter((m) => m._roles?.includes(role.id)).map((m) => m.id) });
client.on('channelDelete', (ch) => ch.guild && rememberDeleted(ch.id, ch));
client.on('roleDelete', (role) => rememberDeleted(role.id, roleSnapshot(role)));

const change = (entry, key) => entry.changes.find((c) => c.key === key);

const AUDIT_PROTECT = {
  [AuditLogEvent.BotAdd]: {
    key: 'antibot',
    label: tr('ajout d\'un bot'),
    undo: async (guild, e) => (await guild.members.fetch(e.targetId)).kick('antibot'),
  },
  [AuditLogEvent.ChannelCreate]: {
    key: 'antichannel',
    label: tr('création d\'un salon'),
    undo: async (guild, e) => guild.channels.cache.get(e.targetId)?.delete('antichannel'),
  },
  [AuditLogEvent.ChannelDelete]: {
    key: 'antichannel',
    label: tr('suppression d\'un salon'),
    async undo(guild, e) {
      const ch = guild.channels.cache.get(e.targetId) || deletedItems.get(e.targetId);
      if (!ch?.clone) return;
      await ch.clone({ reason: 'antichannel' }).catch(() => ch.clone({ parent: null, reason: 'antichannel' }));
    },
  },
  [AuditLogEvent.RoleCreate]: {
    key: 'antirole',
    label: tr('création d\'un rôle'),
    async undo(guild, e) {
      const role = guild.roles.cache.get(e.targetId);
      if (role?.managed) return false;
      await role?.delete('antirole');
    },
  },
  [AuditLogEvent.RoleDelete]: {
    key: 'antirole',
    label: tr('suppression d\'un rôle'),
    async undo(guild, e) {
      const cached = guild.roles.cache.get(e.targetId);
      const snap = cached ? roleSnapshot(cached) : deletedItems.get(e.targetId);
      if (!snap?.role) return;
      if (snap.role.managed) return false;
      const { name, color, hoist, mentionable, permissions, rawPosition } = snap.role;
      const role = await guild.roles.create({ name, colors: { primaryColor: color }, hoist, mentionable, permissions, position: rawPosition, reason: 'antirole' });
      for (const id of snap.members) await guild.members.cache.get(id)?.roles.add(role, 'antirole').catch(() => {});
    },
  },
  [AuditLogEvent.RoleUpdate]: {
    key: 'antiperm',
    label: tr('permissions dangereuses sur un rôle'),
    async undo(guild, e) {
      const c = change(e, 'permissions');
      if (!c) return false;
      const before = BigInt(c.old ?? 0);
      if (!hasDanger(BigInt(c.new ?? 0) & ~before)) return false;
      await guild.roles.cache.get(e.targetId)?.setPermissions(before, 'antiperm');
    },
  },
  [AuditLogEvent.MemberRoleUpdate]: {
    key: 'antiperm',
    label: tr('rôle dangereux donné'),
    async undo(guild, e) {
      const added = (change(e, '$add')?.new || []).map((r) => guild.roles.cache.get(r.id)).filter((r) => r && hasDanger(r.permissions.bitfield));
      if (!added.length) return false;
      const member = await guild.members.fetch(e.targetId);
      await member.roles.remove(added, 'antiperm');
    },
  },
  [AuditLogEvent.MemberBanAdd]: {
    key: 'antiban',
    label: tr('ban d\'un membre'),
    undo: async (guild, e) => (isBlacklisted(guild.id, e.targetId) ? undefined : guild.bans.remove(e.targetId, 'antiban')),
  },
  [AuditLogEvent.MemberKick]: { key: 'antikick', label: tr('expulsion d\'un membre') },
  [AuditLogEvent.MemberPrune]: { key: 'antikick', label: tr('expulsion des membres inactifs') },
  [AuditLogEvent.WebhookCreate]: {
    key: 'antiwebhook',
    label: tr('création d\'un webhook'),
    undo: async (guild, e) => (await guild.fetchWebhooks()).get(e.targetId)?.delete('antiwebhook'),
  },
  [AuditLogEvent.GuildUpdate]: {
    key: 'antiserver',
    label: tr('changement du serveur'),
    async undo(guild, e) {
      const name = change(e, 'name');
      const icon = change(e, 'icon_hash');
      const level = change(e, 'verification_level');
      if (!name && !icon && !level) return false;
      const edit = { reason: 'antiserver' };
      if (name) edit.name = name.old;
      if (level) edit.verificationLevel = level.old;
      if (icon) edit.icon = icon.old ? `https://cdn.discordapp.com/icons/${guild.id}/${icon.old}.png?size=1024` : null;
      await guild.edit(edit);
    },
  },
};

client.on('guildAuditLogEntryCreate', async (entry, guild) => {
  const rule = AUDIT_PROTECT[entry.action];
  if (!rule || !entry.executorId) return;
  if (!getAr(guild.id).enabled || !protectOn(guild.id, rule.key) || isTrusted(guild, entry.executorId)) return;

  let undone = Boolean(rule.undo);
  try {
    if ((await rule.undo?.(guild, entry)) === false) return;
  } catch {
    undone = false;
  }
  const action = await sanction(guild, entry.executorId, rule.key);
  const user = await client.users.fetch(entry.executorId).catch(() => null);
  sendLog(
    guild,
    'antiraid',
    tr('Protection : {0}', rule.key),
    [
      tr('> **Membre :** <@{0}>', entry.executorId),
      tr('> **Action :** {0}', rule.label),
      tr('> **Annulée :** {0}', undone ? tr('oui') : tr('non')),
      tr('> **Sanction :** {0}', action),
    ],
    user
  );
  console.log(`${rule.key}: ${user?.tag ?? entry.executorId}`);
});

const ALT_DAYS = 7;
client.on('guildMemberAdd', async (member) => {
  const ar = getAr(member.guild.id);
  if (member.user.bot || !ar.enabled || !protectOn(member.guild.id, 'antialt') || isTrusted(member.guild, member.id)) return;
  const days = ar.altDays || ALT_DAYS;
  if (Date.now() - member.user.createdTimestamp >= days * 864e5) return;
  const ok = await member.kick('antialt').then(() => true, () => false);
  if (!ok) return;
  sendLog(
    member.guild,
    'antiraid',
    tr('Protection : {0}', 'antialt'),
    [tr('> **Membre :** {0}', member.user), tr('> **Compte créé :** {0}', ts(member.user.createdTimestamp)), tr('> **Minimum :** {0} jours', days)],
    member.user
  );
});

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
function findLink(guild, content) {
  const vanity = (guild.vanityURLCode || '').toLowerCase();
  const links = content.match(/(?:https?:\/\/|www\.)\S+|(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+|\b[\w-]+\.(?:com|net|org|fr|gg|io|co|me|xyz|be|ly|tv|app|dev|link|site|shop|store)(?:\/\S*)?/gi) || [];
  return links.find((l) => !(vanity && new RegExp(`(?:discord\\.gg|discord(?:app)?\\.com\\/invite)\\/${vanity}(?![\\w-])`, 'i').test(l)));
}

function findBadword(guildId, content) {
  const text = plain(content);
  return (getAr(guildId).badwords || []).find((w) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${plain(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(text)
  );
}

const dot = (on) => (on ? '🟢' : '🔴');

function protectPanel(guild) {
  const gid = guild.id;
  const ar = getAr(gid);
  const keys = Object.keys(PROTECTS);
  const lines = [];
  if (!ar.enabled) lines.push(tr('Tout est désactivé · `{0}antiraid on`', cfg(gid, 'prefix')), '');
  for (const group of new Set(keys.map((k) => PROTECTS[k].group))) {
    lines.push(`**${group}**`);
    for (const k of keys) if (PROTECTS[k].group === group) lines.push(`${dot(protectOn(gid, k))} \`${k}\` · ${PROTECTS[k].label}`);
    lines.push('');
  }
  lines.push(
    tr('> **Sanction :** {0}', PUNISHES[ar.punish || 'derank']),
    tr('> **Whitelist :** {0}', ar.whitelist.length ? ar.whitelist.slice(0, 20).map((id) => `<@${id}>`).join(' ') : tr('vide')),
    tr('-# Ajoute tes bots et admins de confiance avec {0}wl, sinon ils seront sanctionnés', cfg(gid, 'prefix'))
  );
  const menu = new StringSelectMenuBuilder()
    .setCustomId('protect_menu')
    .setPlaceholder(tr('Activer ou désactiver...'))
    .setMinValues(1)
    .setMaxValues(keys.length)
    .addOptions(keys.map((k) => new StringSelectMenuOptionBuilder().setLabel(k).setDescription(PROTECTS[k].label).setValue(k).setEmoji(dot(protectOn(gid, k)))));
  return { embeds: [mk(gid, lines.join('\n'), tr('Protections'))], components: [new ActionRowBuilder().addComponents(menu)] };
}

client.on('interactionCreate', async (i) => {
  if (!i.guild || !i.isStringSelectMenu() || i.customId !== 'protect_menu') return;
  if (!i.memberPermissions?.has(PermissionFlagsBits.Administrator)) return i.reply(eph(i.guildId, tr('Permission refusée'))).catch(() => {});
  const keys = i.values.filter((k) => Object.hasOwn(PROTECTS, k));
  if (!isTrusted(i.guild, i.user.id) && keys.some((k) => !PROTECTS[k].admin)) {
    return i.reply(eph(i.guildId, tr('Réservé au propriétaire du serveur et à la whitelist'))).catch(() => {});
  }
  for (const k of keys) setProtect(i.guildId, k, !protectOn(i.guildId, k));
  saveArConfig();
  await i.update(boxEdit(protectPanel(i.guild))).catch(() => {});
});

const WARN_FILE = path.join(__dirname, 'warns.json');
let warns = {};
try {
  warns = JSON.parse(fs.readFileSync(WARN_FILE, 'utf8'));
} catch {
  warns = {};
}
function saveWarns() {
  fs.writeFileSync(WARN_FILE, JSON.stringify(warns, null, 2));
}

const sniped = new Map();
client.on('messageDelete', (m) => {
  if (!m.guild || m.partial || m.author?.bot || !m.content) return;
  sniped.set(m.channel.id, { author: m.author.id, content: m.content, at: Date.now() });
});

const LOG_TYPES = {
  messages: tr('logs-messages'),
  membres: tr('logs-membres'),
  roles: 'logs-roles',
  salons: tr('logs-salons'),
  vocal: tr('logs-vocal'),
  moderation: 'logs-moderation',
  serveur: tr('logs-serveur'),
  commandes: tr('logs-commandes'),
  tickets: 'logs-tickets',
  invites: tr('logs-invites'),
  antiraid: 'logs-antiraid',
};

const LOGS_FILE = path.join(__dirname, 'logs.json');
let logChannels = {};
try {
  logChannels = JSON.parse(fs.readFileSync(LOGS_FILE, 'utf8'));
} catch {
  logChannels = {};
}
function saveLogChannels() {
  fs.writeFileSync(LOGS_FILE, JSON.stringify(logChannels, null, 2));
}

function isLogChannel(guildId, channelId) {
  return Object.values(logChannels[guildId] || {}).includes(channelId);
}

function cut(text, max = 1000) {
  if (!text) return tr('*vide*');
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

async function sendLog(guild, type, title, lines, user) {
  if (!guild) return;
  const id = logChannels[guild.id]?.[type];
  if (!id) return;
  const ch = guild.channels.cache.get(id);
  if (!ch) return;

  const embed = mk(guild.id, lines.filter((l) => l !== null && l !== undefined).join('\n'), title).setTimestamp();
  const foot = footerText(guild.id, '').replace(/[\s•·|-]+$/, '');
  embed.setFooter(foot ? { text: foot } : null);
  if (user) {
    embed.setAuthor({ name: user.tag ?? user.username, iconURL: user.displayAvatarURL() });
    embed.setFooter({ text: [foot, `ID ${user.id}`].filter(Boolean).join(' • ') });
  }
  await ch.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => {});
}

async function getExecutor(guild, type, targetId) {
  try {
    const logs = await guild.fetchAuditLogs({ type, limit: 5 });
    const e = logs.entries.find(
      (x) => x.targetId === targetId && Date.now() - x.createdTimestamp < 15000
    );
    return e ? { executor: e.executor, reason: e.reason } : null;
  } catch {
    return null;
  }
}

function by(info) {
  if (!info) return null;
  return [tr('> **Par :** {0}', info.executor), info.reason ? tr('> **Raison :** {0}', cut(info.reason, 300)) : null]
    .filter(Boolean)
    .join('\n');
}

const ts = (date) => `<t:${Math.floor(new Date(date).getTime() / 1000)}:R>`;

client.on('messageDelete', async (m) => {
  if (!m.guild || m.author?.bot || isLogChannel(m.guild.id, m.channelId)) return;
  if (m.partial) {
    return sendLog(m.guild, 'messages', tr('Message supprimé'), [
      tr('> **Salon :** <#{0}>', m.channelId),
      tr('-# Message trop ancien, contenu inconnu'),
    ]);
  }
  sendLog(
    m.guild,
    'messages',
    tr('Message supprimé'),
    [
      tr('> **Auteur :** {0}', m.author),
      tr('> **Salon :** {0}', m.channel),
      tr('> **Contenu :** {0}', cut(m.content)),
      m.attachments.size ? tr('> **Fichiers :** {0}', m.attachments.map((a) => a.name).join(', ')) : null,
    ],
    m.author
  );
});

client.on('messageUpdate', async (oldM, newM) => {
  if (!newM.guild || newM.author?.bot) return;
  if (oldM.partial || oldM.content === newM.content) return;
  sendLog(
    newM.guild,
    'messages',
    tr('Message modifié'),
    [
      tr('> **Auteur :** {0}', newM.author),
      tr('> **Salon :** {0} · [voir]({1})', newM.channel, newM.url),
      tr('> **Avant :** {0}', cut(oldM.content, 900)),
      tr('> **Après :** {0}', cut(newM.content, 900)),
    ],
    newM.author
  );
});

client.on('messageDeleteBulk', async (messages, channel) => {
  if (!channel.guild || isLogChannel(channel.guild.id, channel.id)) return;
  sendLog(channel.guild, 'messages', tr('Messages supprimés'), [
    tr('> **Salon :** {0}', channel),
    tr('> **Nombre :** {0}', messages.size),
  ]);
});

client.on('guildMemberAdd', async (member) => {
  sendLog(
    member.guild,
    'membres',
    tr('Membre arrivé'),
    [
      tr('> **Membre :** {0}', member),
      tr('> **Compte créé :** {0}', ts(member.user.createdAt)),
      tr('> **Membres :** {0}', member.guild.memberCount),
    ],
    member.user
  );
});

client.on('guildMemberRemove', async (member) => {
  const roles = member.roles?.cache.filter((r) => r.id !== member.guild.id).map((r) => `${r}`) || [];
  sendLog(
    member.guild,
    'membres',
    tr('Membre parti'),
    [
      tr('> **Membre :** {0}', member.user),
      member.joinedAt ? tr('> **Arrivé :** {0}', ts(member.joinedAt)) : null,
      roles.length ? tr('> **Rôles :** {0}', cut(roles.join(' '), 900)) : null,
    ],
    member.user
  );

  const kick = await getExecutor(member.guild, AuditLogEvent.MemberKick, member.id);
  if (kick) {
    sendLog(member.guild, 'moderation', tr('Membre expulsé'), [tr('> **Membre :** {0}', member.user), by(kick)], member.user);
  }
});

client.on('guildMemberUpdate', async (oldM, newM) => {
  if (oldM.partial) return;
  const guild = newM.guild;

  if (oldM.nickname !== newM.nickname) {
    sendLog(
      guild,
      'membres',
      tr('Pseudo modifié'),
      [tr('> **Membre :** {0}', newM), tr('> **Avant :** {0}', oldM.nickname || tr('*aucun*')), tr('> **Après :** {0}', newM.nickname || tr('*aucun*'))],
      newM.user
    );
  }

  const added = newM.roles.cache.filter((r) => !oldM.roles.cache.has(r.id));
  const removed = oldM.roles.cache.filter((r) => !newM.roles.cache.has(r.id));
  if (added.size || removed.size) {
    const info = await getExecutor(guild, AuditLogEvent.MemberRoleUpdate, newM.id);
    sendLog(
      guild,
      'roles',
      tr('Rôles du membre modifiés'),
      [
        tr('> **Membre :** {0}', newM),
        added.size ? tr('> **Ajouté :** {0}', added.map((r) => `${r}`).join(' ')) : null,
        removed.size ? tr('> **Retiré :** {0}', removed.map((r) => `${r}`).join(' ')) : null,
        info ? tr('> **Par :** {0}', info.executor) : null,
      ],
      newM.user
    );
  }

  const oldT = oldM.communicationDisabledUntilTimestamp || 0;
  const newT = newM.communicationDisabledUntilTimestamp || 0;
  if (oldT !== newT) {
    const info = await getExecutor(guild, AuditLogEvent.MemberUpdate, newM.id);
    const muted = newT > Date.now();
    sendLog(
      guild,
      'moderation',
      muted ? tr('Membre mute') : tr('Membre demute'),
      [tr('> **Membre :** {0}', newM), muted ? tr('> **Fin :** {0}', ts(newT)) : null, by(info)],
      newM.user
    );
  }
});

client.on('userUpdate', async (oldU, newU) => {
  if (oldU.partial || oldU.username === newU.username) return;
  for (const guild of client.guilds.cache.values()) {
    if (!guild.members.cache.has(newU.id)) continue;
    sendLog(
      guild,
      'membres',
      tr('Nom d\'utilisateur modifié'),
      [tr('> **Membre :** {0}', newU), tr('> **Avant :** {0}', oldU.username), tr('> **Après :** {0}', newU.username)],
      newU
    );
  }
});

client.on('guildBanAdd', async (ban) => {
  const info = await getExecutor(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
  sendLog(ban.guild, 'moderation', tr('Membre banni'), [tr('> **Membre :** {0}', ban.user), by(info)], ban.user);
});

client.on('guildBanRemove', async (ban) => {
  const info = await getExecutor(ban.guild, AuditLogEvent.MemberBanRemove, ban.user.id);
  sendLog(ban.guild, 'moderation', tr('Membre débanni'), [tr('> **Membre :** {0}', ban.user), by(info)], ban.user);
});

client.on('roleCreate', async (role) => {
  const info = await getExecutor(role.guild, AuditLogEvent.RoleCreate, role.id);
  sendLog(role.guild, 'roles', tr('Rôle créé'), [tr('> **Rôle :** {0}', role), by(info)]);
});

client.on('roleDelete', async (role) => {
  const info = await getExecutor(role.guild, AuditLogEvent.RoleDelete, role.id);
  sendLog(role.guild, 'roles', tr('Rôle supprimé'), [tr('> **Rôle :** {0}', role.name), by(info)]);
});

client.on('roleUpdate', async (oldR, newR) => {
  const changes = [];
  if (oldR.name !== newR.name) changes.push(tr('> **Nom :** {0} → {1}', oldR.name, newR.name));
  if (oldR.color !== newR.color) changes.push(tr('> **Couleur :** {0} → {1}', oldR.hexColor, newR.hexColor));
  if (oldR.permissions.bitfield !== newR.permissions.bitfield) changes.push(tr('> **Permissions :** modifiées'));
  if (oldR.hoist !== newR.hoist) changes.push(tr('> **Affiché à part :** {0}', newR.hoist ? tr('oui') : tr('non')));
  if (oldR.mentionable !== newR.mentionable) changes.push(tr('> **Mentionnable :** {0}', newR.mentionable ? tr('oui') : tr('non')));
  if (!changes.length) return;
  const info = await getExecutor(newR.guild, AuditLogEvent.RoleUpdate, newR.id);
  sendLog(newR.guild, 'roles', tr('Rôle modifié'), [tr('> **Rôle :** {0}', newR), ...changes, by(info)]);
});

client.on('channelCreate', async (ch) => {
  if (!ch.guild) return;
  const info = await getExecutor(ch.guild, AuditLogEvent.ChannelCreate, ch.id);
  sendLog(ch.guild, 'salons', tr('Salon créé'), [tr('> **Salon :** {0} ({1})', ch, ch.name), by(info)]);
});

client.on('channelDelete', async (ch) => {
  if (!ch.guild) return;
  const info = await getExecutor(ch.guild, AuditLogEvent.ChannelDelete, ch.id);
  sendLog(ch.guild, 'salons', tr('Salon supprimé'), [tr('> **Salon :** {0}', ch.name), by(info)]);
});

client.on('channelUpdate', async (oldC, newC) => {
  if (!newC.guild) return;
  const changes = [];
  if (oldC.name !== newC.name) changes.push(tr('> **Nom :** {0} → {1}', oldC.name, newC.name));
  if ((oldC.topic || '') !== (newC.topic || '')) changes.push(tr('> **Sujet :** {0}', cut(newC.topic, 300)));
  if (oldC.parentId !== newC.parentId) changes.push(tr('> **Catégorie :** {0}', newC.parent?.name || tr('*aucune*')));
  if (oldC.rateLimitPerUser !== newC.rateLimitPerUser) changes.push(tr('> **Slowmode :** {0}s', newC.rateLimitPerUser || 0));
  const ow = (c) => JSON.stringify(c.permissionOverwrites?.cache.map((o) => [o.id, o.allow.bitfield.toString(), o.deny.bitfield.toString()]) || []);
  if (ow(oldC) !== ow(newC)) changes.push(tr('> **Permissions :** modifiées'));
  if (!changes.length) return;
  sendLog(newC.guild, 'salons', tr('Salon modifié'), [tr('> **Salon :** {0}', newC), ...changes]);
});

client.on('voiceStateUpdate', async (oldS, newS) => {
  const member = newS.member;
  if (!member || member.user.bot || oldS.channelId === newS.channelId) return;
  let title;
  let line;
  if (!oldS.channelId) {
    title = tr('Vocal rejoint');
    line = tr('> **Salon :** {0}', newS.channel);
  } else if (!newS.channelId) {
    title = tr('Vocal quitté');
    line = tr('> **Salon :** {0}', oldS.channel);
  } else {
    title = tr('Vocal changé');
    line = tr('> **Salon :** {0} → {1}', oldS.channel, newS.channel);
  }
  sendLog(newS.guild, 'vocal', title, [tr('> **Membre :** {0}', member), line], member.user);
});

client.on('guildUpdate', async (oldG, newG) => {
  const changes = [];
  if (oldG.name !== newG.name) changes.push(tr('> **Nom :** {0} → {1}', oldG.name, newG.name));
  if (oldG.icon !== newG.icon) changes.push(tr('> **Icône :** modifiée'));
  if (oldG.banner !== newG.banner) changes.push(tr('> **Bannière :** modifiée'));
  if (oldG.vanityURLCode !== newG.vanityURLCode) changes.push(tr('> **Lien perso :** {0}', newG.vanityURLCode || tr('*aucun*')));
  if (oldG.premiumSubscriptionCount !== newG.premiumSubscriptionCount) {
    changes.push(tr('> **Boosts :** {0} → {1}', oldG.premiumSubscriptionCount ?? 0, newG.premiumSubscriptionCount ?? 0));
  }
  if (!changes.length) return;
  sendLog(newG, 'serveur', tr('Serveur modifié'), changes);
});

client.on('inviteCreate', async (inv) => {
  if (!inv.guild) return;
  const guild = client.guilds.cache.get(inv.guild.id);
  sendLog(
    guild,
    'serveur',
    tr('Invitation créée'),
    [
      tr('> **Code :** {0}', inv.code),
      tr('> **Salon :** {0}', inv.channel),
      tr('> **Par :** {0}', inv.inviter ?? tr('inconnu')),
      tr('> **Expire :** {0}', inv.expiresAt ? ts(inv.expiresAt) : tr('jamais')),
    ],
    inv.inviter
  );
});

client.on('emojiCreate', (e) => sendLog(e.guild, 'serveur', tr('Emoji ajouté'), [tr('> **Emoji :** {0} `:{1}:`', e, e.name)]));
client.on('emojiDelete', (e) => sendLog(e.guild, 'serveur', tr('Emoji supprimé'), [tr('> **Emoji :** `:{0}:`', e.name)]));

const STATS_FILE = path.join(__dirname, 'stats.json');
let stats = {};
try {
  stats = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
} catch {
  stats = {};
}
let statsDirty = false;
setInterval(() => {
  if (!statsDirty) return;
  statsDirty = false;
  fs.writeFile(STATS_FILE, JSON.stringify(stats), () => {});
}, 30 * 1000);

function getStat(guildId, userId) {
  stats[guildId] ??= {};
  return (stats[guildId][userId] ??= { m: 0, v: 0 });
}

function parseThreshold(name) {
  const m = /\+\s*(\d+(?:[.,]\d+)?)\s*(k)?/i.exec(name);
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.')) * (m[2] ? 1000 : 1);
  return Number.isFinite(n) ? n : null;
}

const RANKS_FILE = path.join(__dirname, 'ranks.json');
let ranksCfg = {};
try {
  ranksCfg = JSON.parse(fs.readFileSync(RANKS_FILE, 'utf8'));
} catch {
  ranksCfg = {};
}
const PINGS_FILE = path.join(__dirname, 'pingroles.json');
let pingPerms = {};
try {
  pingPerms = JSON.parse(fs.readFileSync(PINGS_FILE, 'utf8'));
} catch {
  pingPerms = {};
}
const savePingPerms = () => fs.writeFile(PINGS_FILE, JSON.stringify(pingPerms, null, 2), () => {});

const saveRanks = () => fs.writeFile(RANKS_FILE, JSON.stringify(ranksCfg, null, 2), () => {});

function rankRoles(guild) {
  const msg = [];
  const voc = [];
  const set = ranksCfg[guild.id] || {};
  for (const role of guild.roles.cache.values()) {
    if (role.managed) continue;
    const conf = set[role.id];
    if (conf) {
      (conf.type === 'v' ? voc : msg).push({ role, t: conf.t });
      continue;
    }
    const t = parseThreshold(role.name);
    if (t === null) continue;
    (/vocal|voice|voz/i.test(role.name) ? voc : msg).push({ role, t });
  }
  msg.sort((a, b) => a.t - b.t);
  voc.sort((a, b) => a.t - b.t);
  return { msg, voc };
}

async function applyRanks(member) {
  if (!member || member.user.bot) return;
  const s = getStat(member.guild.id, member.id);
  const { msg, voc } = rankRoles(member.guild);

  for (const [list, value] of [
    [msg, s.m],
    [voc, s.v / 3600],
  ]) {
    if (!list.length) continue;
    const reached = list.filter((r) => value >= r.t).pop();
    try {
      for (const { role } of list) {
        const want = reached?.role.id === role.id;
        const has = member.roles.cache.has(role.id);
        if (want && !has && role.editable) {
          await member.roles.add(role, tr('Rang'));
          console.log(tr('Rang: {0}', member.user.tag));
        } else if (!want && has && role.editable) {
          await member.roles.remove(role, tr('Rang'));
        }
      }
    } catch {
      console.error(tr('Erreur rang: {0}', member.user.tag));
    }
  }
}

function nextRank(list, value) {
  return list.find((r) => value < r.t) || null;
}

function formatHours(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

const nf = new Intl.NumberFormat(LOCALE);

client.on('messageCreate', (msg) => {
  if (msg.author.bot || !msg.guild || msg.content.startsWith(cfg(msg.guild.id, 'prefix'))) return;
  getStat(msg.guild.id, msg.author.id).m++;
  statsDirty = true;
  applyRanks(msg.member);
});

setInterval(() => {
  for (const guild of client.guilds.cache.values()) {
    for (const vs of guild.voiceStates.cache.values()) {
      if (!vs.channelId || !vs.member || vs.member.user.bot) continue;
      getStat(guild.id, vs.id).v += 60;
      statsDirty = true;
      applyRanks(vs.member);
    }
  }
}, 60 * 1000);

const COPY_DIR = path.join(__dirname, 'backups');
const COPY_MAX = 25;
fs.mkdirSync(COPY_DIR, { recursive: true });

const copyName = (text) => plain(String(text || '')).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
const copyPath = (name) => path.join(COPY_DIR, `${copyName(name)}.json`);

function readCopy(name) {
  try {
    const copy = JSON.parse(fs.readFileSync(copyPath(name), 'utf8'));
    return copy.meta?.counts && Array.isArray(copy.roles) && Array.isArray(copy.channels) ? copy : null;
  } catch {
    return null;
  }
}

const canUseCopy = (copy, userId) => botOwners.has(userId) || copy.meta.by === userId;
function listCopies(userId) {
  return fs
    .readdirSync(COPY_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ name: f.slice(0, -5), copy: readCopy(f.slice(0, -5)) }))
    .filter((x) => x.copy && x.name === copyName(x.name) && canUseCopy(x.copy, userId))
    .sort((a, b) => b.copy.meta.createdAt - a.copy.meta.createdAt);
}

async function embedImage(url) {
  if (!url) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!res?.ok) return null;
  const data = await res.arrayBuffer().catch(() => null);
  return data && `data:${res.headers.get('content-type') || 'image/png'};base64,${Buffer.from(data).toString('base64')}`;
}

function stripIds(copy) {
  const ids = new Map();
  const num = (id) => {
    if (!id) return null;
    if (!ids.has(id)) ids.set(id, String(ids.size + 1));
    return ids.get(id);
  };
  const perms = (list) => list.map((p) => ({ ...p, role: num(p.role) }));
  const s = copy.settings;
  return {
    ...copy,
    settings: { ...s, afkChannel: num(s.afkChannel), systemChannel: num(s.systemChannel), rulesChannel: num(s.rulesChannel), updatesChannel: num(s.updatesChannel) },
    roles: copy.roles.map((r) => ({ ...r, id: num(r.id) })),
    categories: copy.categories.map((c) => ({ ...c, id: num(c.id), perms: perms(c.perms) })),
    channels: copy.channels.map((c) => ({ ...c, id: num(c.id), parent: num(c.parent), perms: perms(c.perms) })),
  };
}

async function writeCopy(guild, name, userId) {
  const copy = stripIds(await snapshotGuild(guild));
  copy.meta = { ...copy.meta, createdAt: Date.now(), by: userId };
  [copy.settings.icon, copy.settings.banner] = await Promise.all([embedImage(copy.settings.icon), embedImage(copy.settings.banner)]);
  copy.emojis = (await Promise.all(copy.emojis.map(async (e) => ({ ...e, url: await embedImage(e.url) })))).filter((e) => e.url);
  copy.meta.counts.emojis = copy.emojis.length;
  const tmp = `${copyPath(name)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(copy, null, 2));
  fs.renameSync(tmp, copyPath(name));
  return copy;
}

function serializeOverwrites(guild, ch) {
  return ch.permissionOverwrites.cache
    .filter((o) => o.type === 0 && (o.id === guild.id || guild.roles.cache.has(o.id)))
    .map((o) => ({ role: o.id, allow: o.allow.bitfield.toString(), deny: o.deny.bitfield.toString() }));
}

async function snapshotGuild(guild) {
  await guild.channels.fetch().catch(() => {});
  await guild.roles.fetch().catch(() => {});

  const roles = guild.roles.cache
    .filter((r) => !r.managed)
    .sort((a, b) => b.position - a.position)
    .map((r) => ({
      id: r.id,
      everyone: r.id === guild.id,
      name: r.name,
      color: r.color,
      hoist: r.hoist,
      mentionable: r.mentionable,
      permissions: r.permissions.bitfield.toString(),
    }));

  const sorted = (filter) =>
    guild.channels.cache.filter(filter).sort((a, b) => a.rawPosition - b.rawPosition || a.id.localeCompare(b.id));

  const categories = sorted((c) => c.type === ChannelType.GuildCategory).map((c) => ({
    id: c.id,
    name: c.name,
    perms: serializeOverwrites(guild, c),
  }));

  const channels = sorted((c) => c.type !== ChannelType.GuildCategory && !c.isThread()).map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    parent: c.parentId,
    synced: Boolean(c.parent && c.permissionsLocked),
    topic: c.topic ?? null,
    nsfw: Boolean(c.nsfw),
    slowmode: c.rateLimitPerUser ?? 0,
    bitrate: c.bitrate ?? null,
    userLimit: c.userLimit ?? null,
    perms: serializeOverwrites(guild, c),
  }));

  return {
    meta: {
      name: guild.name,
      counts: { roles: roles.length, categories: categories.length, channels: channels.length, emojis: guild.emojis.cache.size },
    },
    settings: {
      name: guild.name,
      icon: guild.iconURL({ size: 1024, extension: 'png' }),
      banner: guild.bannerURL({ size: 1024, extension: 'png' }),
      verificationLevel: guild.verificationLevel,
      explicitContentFilter: guild.explicitContentFilter,
      defaultMessageNotifications: guild.defaultMessageNotifications,
      afkTimeout: guild.afkTimeout,
      afkChannel: guild.afkChannelId,
      systemChannel: guild.systemChannelId,
      rulesChannel: guild.rulesChannelId,
      updatesChannel: guild.publicUpdatesChannelId,
    },
    roles,
    categories,
    channels,
    emojis: guild.emojis.cache.map((e) => ({ name: e.name, url: e.imageURL({ size: 128 }), animated: e.animated })),
  };
}

async function applyCopy(guild, backup, keepChannelId, progress) {
  const errors = [];
  const stuck = [];
  const step = (t) => progress(t).catch(() => {});

  await step(tr('Suppression des salons...'));
  for (const ch of guild.channels.cache.values()) {
    if (ch.id === keepChannelId) continue;
    await ch.delete(tr('Chargement')).catch(() => stuck.push(ch));
  }
  await step(tr('Suppression des rôles...'));
  for (const role of guild.roles.cache.values()) {
    if (role.managed || role.id === guild.id) continue;
    await role.delete(tr('Chargement')).catch(() => errors.push(tr('rôle {0}', role.name)));
  }

  await step(tr('Création des rôles ({0})...', backup.roles.length));
  const roleMap = new Map();
  for (const r of backup.roles) {
    if (r.everyone) {
      await guild.roles.everyone.setPermissions(BigInt(r.permissions)).catch(() => errors.push('@everyone'));
      roleMap.set(r.id, guild.id);
      continue;
    }
    const created = await guild.roles
      .create({
        name: r.name,
        color: r.color,
        hoist: r.hoist,
        mentionable: r.mentionable,
        permissions: BigInt(r.permissions),
        reason: tr('Chargement'),
      })
      .catch(() => null);
    if (created) roleMap.set(r.id, created.id);
    else errors.push(tr('rôle {0}', r.name));
  }

  const mapPerms = (perms) =>
    perms
      .filter((p) => roleMap.has(p.role))
      .map((p) => ({ id: roleMap.get(p.role), allow: BigInt(p.allow), deny: BigInt(p.deny) }));

  await step(tr('Création des catégories ({0})...', backup.categories.length));
  const chanMap = new Map();
  for (const c of backup.categories) {
    const created = await guild.channels
      .create({ name: c.name, type: ChannelType.GuildCategory, permissionOverwrites: mapPerms(c.perms) })
      .catch(() => null);
    if (created) chanMap.set(c.id, created.id);
    else errors.push(tr('catégorie {0}', c.name));
  }

  await step(tr('Création des salons ({0})...', backup.channels.length));
  const voiceTypes = [ChannelType.GuildVoice, ChannelType.GuildStageVoice];
  for (const c of backup.channels) {
    const parent = c.parent ? chanMap.get(c.parent) : undefined;
    const parentData = backup.categories.find((x) => x.id === c.parent);
    const base = {
      name: c.name,
      parent,
      nsfw: c.nsfw,
      permissionOverwrites: mapPerms(c.synced && parentData ? parentData.perms : c.perms),
    };
    const isVoice = voiceTypes.includes(c.type);
    const opts = isVoice
      ? { ...base, type: c.type, bitrate: Math.min(c.bitrate || 64000, guild.maximumBitrate), userLimit: c.userLimit || 0 }
      : { ...base, type: c.type, topic: c.topic || undefined, rateLimitPerUser: c.slowmode || 0 };

    let created = await guild.channels.create(opts).catch(() => null);
    if (!created) {
      const fallback = isVoice
        ? { ...base, type: ChannelType.GuildVoice, userLimit: c.userLimit || 0 }
        : { ...base, type: ChannelType.GuildText, topic: c.topic || undefined, rateLimitPerUser: c.slowmode || 0 };
      created = await guild.channels.create(fallback).catch(() => null);
    }
    if (created) chanMap.set(c.id, created.id);
    else errors.push(tr('salon {0}', c.name));
  }

  await step(tr('Paramètres du serveur...'));
  const s = backup.settings;
  const edit = {
    name: s.name,
    verificationLevel: s.verificationLevel,
    explicitContentFilter: s.explicitContentFilter,
    defaultMessageNotifications: s.defaultMessageNotifications,
    afkTimeout: s.afkTimeout,
    afkChannel: s.afkChannel ? chanMap.get(s.afkChannel) ?? null : null,
    systemChannel: s.systemChannel ? chanMap.get(s.systemChannel) ?? null : null,
  };
  await guild.edit(edit).catch(() => errors.push(tr('paramètres')));
  if (stuck.length) {
    const texts = [...chanMap.values()].filter((id) => guild.channels.cache.get(id)?.type === ChannelType.GuildText);
    if (guild.features.includes('COMMUNITY') && texts.length) {
      const rulesChannel = chanMap.get(s.rulesChannel) ?? texts[0];
      const publicUpdatesChannel = chanMap.get(s.updatesChannel) ?? texts.at(-1);
      await guild.edit({ rulesChannel, publicUpdatesChannel }).catch(() => {});
    }
    for (const ch of stuck) await ch.delete(tr('Chargement')).catch(() => errors.push(tr('salon {0}', ch.name)));
  }
  if (s.icon) await guild.setIcon(s.icon).catch(() => errors.push(tr('icône')));
  if (s.banner) await guild.setBanner(s.banner).catch(() => {});

  await step(`Emojis (${backup.emojis.length})...`);
  for (const e of backup.emojis) {
    if (guild.emojis.cache.some((x) => x.name === e.name)) continue;
    await guild.emojis.create({ attachment: e.url, name: e.name }).catch(() => errors.push(`emoji ${e.name}`));
  }

  return { errors, chanMap };
}

let statusIdx = 0;

function showStatus() {
  const { etat, liens } = CONFIG.statut;
  const name = liens[statusIdx++ % liens.length];
  client.user.setPresence({ status: etat, activities: name ? [{ name, type: ActivityType.Watching }] : [] });
}

client.once('clientReady', () => {
  showStatus();
  if (CONFIG.statut.liens.length > 1) setInterval(showStatus, Math.max(5, Number(CONFIG.statut.secondes) || 10) * 1000);
});

const OFFER_DIR = path.join(__dirname, 'offres');

function offerExists(name) {
  return /^[a-z0-9_-]+$/i.test(name || '') && fs.existsSync(path.join(OFFER_DIR, `${name.toLowerCase()}.json`));
}

function offerNames() {
  try {
    return fs.readdirSync(OFFER_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  } catch {
    return [];
  }
}

function buildOffer(guild, offer) {
  const files = new Map();
  const image = (src) => {
    if (/^https?:\/\//i.test(src)) return src;
    const name = path.basename(src);
    files.set(name, { attachment: path.join(OFFER_DIR, name), name });
    return `attachment://${name}`;
  };
  const emojis = (t) =>
    t.replace(/\{emoji:(\w+)(?:\|([^}]*))?\}/g, (m, name, other = '') => guild.emojis.cache.find((e) => e.name === name)?.toString() ?? other);
  const text = (lines) => new TextDisplayBuilder().setContent(emojis([].concat(lines).join('\n')));

  const container = new ContainerBuilder();
  if (offer.couleur) container.setAccentColor(parseInt(offer.couleur.replace('#', ''), 16));
  if (offer.banniere) {
    container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(image(offer.banniere))));
  }
  (offer.blocs || []).forEach((b, k) => {
    if (k) container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
    if (b.texte && b.vignette) {
      container.addSectionComponents(
        new SectionBuilder().addTextDisplayComponents(text(b.texte)).setThumbnailAccessory(new ThumbnailBuilder().setURL(image(b.vignette)))
      );
    } else if (b.texte) container.addTextDisplayComponents(text(b.texte));
    if (b.note) container.addTextDisplayComponents(text(b.note));
    if (b.boutons?.length) {
      container.addActionRowComponents(
        new ActionRowBuilder().addComponents(
          b.boutons.map((x) => {
            const button = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(x.lien).setLabel(x.texte);
            const icon = buttonEmoji(emojis(x.emoji || ''));
            if (icon) button.setEmoji(icon);
            return button;
          })
        )
      );
    }
  });
  return { components: [container], files: [...files.values()], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } };
}

async function sendOffer(msg, name) {
  try {
    const offer = JSON.parse(fs.readFileSync(path.join(OFFER_DIR, `${name.toLowerCase()}.json`), 'utf8'));
    await msg.channel.send(buildOffer(msg.guild, offer));
  } catch (e) {
    return say(msg, tr('Offre `{0}` impossible à envoyer : {1}', name, cut(e.message, 500)));
  }
  await msg.delete().catch(() => {});
}

const pendingLoads = new Map();

const GWL_FILE = path.join(__dirname, 'servers-whitelist.json');
let serverWl = null;
try {
  serverWl = JSON.parse(fs.readFileSync(GWL_FILE, 'utf8'));
} catch {
  serverWl = null;
}
function saveServerWl() {
  fs.writeFileSync(GWL_FILE, JSON.stringify(serverWl, null, 2));
}

let botOwners = new Set();

client.once('clientReady', async () => {
  const app = await client.application.fetch().catch(() => null);
  const owner = app?.owner;
  if (owner?.members) botOwners = new Set(owner.members.map((m) => m.id));
  else if (owner?.id) botOwners = new Set([owner.id]);
});

client.on('guildCreate', async (guild) => {
  if (!Array.isArray(serverWl) || serverWl.includes(guild.id)) return;
  console.log(tr('Serveur non autorise, quitte: {0}', guild.name));
  await guild.leave().catch(() => {});
});

function parseDuration(str) {
  const m = /^(\d+)(s|m|h|j|d)$/i.exec(str || '');
  if (!m) return null;
  const mult = { s: 1e3, m: 6e4, h: 36e5, j: 864e5, d: 864e5 }[m[2].toLowerCase()];
  const ms = Number(m[1]) * mult;
  return ms > 0 && ms <= 28 * 864e5 ? ms : null;
}

function getId(arg) {
  const m = /^<@[!&]?(\d+)>$/.exec(arg || '') || /^(\d{15,21})$/.exec(arg || '');
  return m ? m[1] : null;
}

async function fetchAllMembers(guild) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await guild.members.fetch();
    } catch (e) {
      if (guild.members.cache.size >= guild.memberCount) return guild.members.cache;
      const wait = Number(e?.data?.retry_after);
      if (attempt || !(wait > 0)) break;
      await new Promise((r) => setTimeout(r, Math.min(wait, 35) * 1000 + 500));
    }
  }
  return null;
}

async function getMember(guild, arg) {
  const id = getId(arg);
  return id ? guild.members.fetch(id).catch(() => null) : null;
}

function canTarget(mod, target) {
  if (target.id === mod.id) return false;
  if (target.id === mod.guild.ownerId) return false;
  if (mod.id === mod.guild.ownerId) return true;
  return mod.roles.highest.position > target.roles.highest.position;
}

const commands = {
  help: {
    perm: null,
    async run(msg, args) {
      const name = (args[0] || '').toLowerCase().replace(msg.prefix, '');
      if (name && Object.hasOwn(commands, name)) {
        const rows = HELP.flatMap((c) => c.cmds).filter(([usage]) => commands[usage.split(' ')[0]] === commands[name]);
        const others = Object.keys(commands).filter((k) => k !== name && commands[k] === commands[name]);
        const lines = rows.map(([usage, text]) => `\`${msg.prefix}${usage}\` · ${text}`);
        if (others.length) lines.push('', tr('-# Aussi : {0}', others.map((k) => msg.prefix + k).join(' · ')));
        return say(msg, lines.join('\n'), `${msg.prefix}${name}`);
      }
      if (name) return say(msg, tr('Commande inconnue · `{0}help`', msg.prefix));
      return msg.reply(box({ ...helpPanel(msg.guild, msg.author.id), allowedMentions: { repliedUser: false } }));
    },
  },

  ban: {
    perm: PermissionFlagsBits.BanMembers,
    async run(msg, args) {
      const id = getId(args[0]);
      if (!id) return say(msg, tr('Membre introuvable'));
      const reason = args.slice(1).join(' ') || tr('Aucune raison');
      const target = await msg.guild.members.fetch(id).catch(() => null);
      if (target) {
        if (!canTarget(msg.member, target)) return say(msg, tr('Permission refusee'));
        if (!target.bannable) return say(msg, tr('Impossible de bannir'));
      }
      await msg.guild.bans.create(id, { reason: `${msg.author.tag}: ${reason}` });
      return say(msg, tr('Membre banni'));
    },
  },

  deban: {
    perm: PermissionFlagsBits.BanMembers,
    async run(msg, args) {
      const id = getId(args[0]);
      if (!id) return say(msg, tr('ID invalide'));
      const ok = await msg.guild.bans.remove(id, tr('Par {0}', msg.author.tag)).then(() => true, () => false);
      return say(msg, ok ? tr('Membre debanni') : tr('Pas banni'));
    },
  },

  kick: {
    perm: PermissionFlagsBits.KickMembers,
    async run(msg, args) {
      const target = await getMember(msg.guild, args[0]);
      if (!target) return say(msg, tr('Membre introuvable'));
      if (!canTarget(msg.member, target)) return say(msg, tr('Permission refusee'));
      if (!target.kickable) return say(msg, tr('Impossible d\'expulser'));
      const reason = args.slice(1).join(' ') || tr('Aucune raison');
      await target.kick(`${msg.author.tag}: ${reason}`);
      return say(msg, tr('Membre expulse'));
    },
  },

  mute: {
    perm: PermissionFlagsBits.ModerateMembers,
    async run(msg, args) {
      const target = await getMember(msg.guild, args[0]);
      if (!target) return say(msg, tr('Membre introuvable'));
      const ms = parseDuration(args[1]);
      if (!ms) return say(msg, tr('Duree invalide'));
      if (!canTarget(msg.member, target)) return say(msg, tr('Permission refusee'));
      if (!target.moderatable) return say(msg, tr('Impossible de mute'));
      const reason = args.slice(2).join(' ') || tr('Aucune raison');
      await target.timeout(ms, `${msg.author.tag}: ${reason}`);
      return say(msg, tr('Membre mute'));
    },
  },

  unmute: {
    perm: PermissionFlagsBits.ModerateMembers,
    async run(msg, args) {
      const target = await getMember(msg.guild, args[0]);
      if (!target) return say(msg, tr('Membre introuvable'));
      if (!target.moderatable) return say(msg, tr('Impossible de demute'));
      await target.timeout(null, tr('Par {0}', msg.author.tag));
      return say(msg, tr('Membre demute'));
    },
  },

  clear: {
    perm: PermissionFlagsBits.ManageMessages,
    async run(msg, args) {
      const n = Number(args[0]);
      if (!Number.isInteger(n) || n < 1 || n > 100) return say(msg, tr('Nombre entre 1-100'));
      await msg.delete().catch(() => {});
      const deleted = await msg.channel.bulkDelete(n, true);
      const r = await msg.channel.send({ embeds: [mk(msg.guild.id, tr('{0} messages supprimés', deleted.size))] });
      setTimeout(() => r.delete().catch(() => {}), 3000);
    },
  },

  lock: {
    perm: PermissionFlagsBits.ManageChannels,
    async run(msg) {
      await msg.channel.permissionOverwrites.edit(msg.guild.roles.everyone, { SendMessages: false });
      return say(msg, tr('Salon verrouille'));
    },
  },

  unlock: {
    perm: PermissionFlagsBits.ManageChannels,
    async run(msg) {
      await msg.channel.permissionOverwrites.edit(msg.guild.roles.everyone, { SendMessages: null });
      return say(msg, tr('Salon deverrouille'));
    },
  },

  all: {
    perm: PermissionFlagsBits.ManageRoles,
    async run(msg, args) {
      const m = /^<@&(\d+)>$/.exec(args[0] || '') || /^(\d{15,21})$/.exec(args[0] || '');
      const role = m ? msg.guild.roles.cache.get(m[1]) : null;
      if (!role) return say(msg, tr('Role introuvable'));
      if (role.managed || role.id === msg.guild.id) return say(msg, tr('Role non attribuable'));
      if (msg.member.id !== msg.guild.ownerId && role.position >= msg.member.roles.highest.position) {
        return say(msg, tr('Permission refusee'));
      }
      if (!role.editable) return say(msg, tr('Role trop haut'));

      const members = await msg.guild.members.fetch();
      const todo = members.filter((mb) => !mb.user.bot && !mb.roles.cache.has(role.id));
      if (todo.size === 0) return say(msg, tr('Deja tous attribues'));

      const status = await say(msg, tr('Ajout en cours ({0})', todo.size));
      let done = 0;
      let failed = 0;
      for (const mb of todo.values()) {
        const ok = await mb.roles.add(role, tr('+all par {0}', msg.author.tag)).then(() => true, () => false);
        ok ? done++ : failed++;
        if ((done + failed) % 25 === 0) {
          status.edit({ embeds: [mk(msg.guild.id, tr('Ajout en cours ({0}/{1})', done + failed, todo.size))] }).catch(() => {});
        }
      }
      return status.edit({
        embeds: [mk(msg.guild.id, tr('Rôle ajouté à {0} membres', done) + (failed ? tr(' (échecs : {0})', failed) : ''))],
      });
    },
  },

  giveaway: {
    perm: PermissionFlagsBits.ManageGuild,
    async run(msg, args) {
      const ms = parseDuration(args[0]);
      if (!ms) return say(msg, tr('Usage: {0}giveaway 1h 1 [@role] lot', msg.prefix));
      const winners = Number(args[1]);
      if (!Number.isInteger(winners) || winners < 1 || winners > 20) return say(msg, tr('Gagnants entre 1-20'));

      let rest = args.slice(2);
      let roleId = null;
      const rm = /^<@&(\d+)>$/.exec(rest[0] || '') || /^(\d{15,21})$/.exec(rest[0] || '');
      if (rm && msg.guild.roles.cache.has(rm[1])) {
        roleId = rm[1];
        rest = rest.slice(1);
      } else if (/^<@&\d+>$/.test(rest[0] || '')) {
        return say(msg, tr('Rôle introuvable'));
      }
      const prize = rest.join(' ');
      if (!prize) return say(msg, tr('Lot manquant'));

      const g = {
        guildId: msg.guild.id,
        channelId: msg.channel.id,
        hostId: msg.author.id,
        prize,
        winners,
        roleId,
        createdAt: Date.now(),
        endAt: Date.now() + ms,
        participants: [],
        winnerIds: [],
        ended: false,
      };
      const sent = await msg.channel.send(box(gwPayload(g)));
      giveaways[sent.id] = g;
      saveGiveaways();
      await msg.delete().catch(() => {});
    },
  },

  gend: {
    perm: PermissionFlagsBits.ManageGuild,
    async run(msg, args) {
      const g = giveaways[args[0]];
      if (!g) return say(msg, tr('Giveaway introuvable'));
      if (g.ended) return say(msg, tr('Deja termine'));
      await endGiveaway(args[0]);
      return say(msg, tr('Giveaway termine'));
    },
  },

  reroll: {
    perm: PermissionFlagsBits.ManageGuild,
    async run(msg, args) {
      const g = giveaways[args[0]];
      if (!g) return say(msg, tr('Giveaway introuvable'));
      if (!g.ended) return say(msg, tr('Pas encore termine'));
      const n = Number(args[1]) || 1;
      const pool = (await validParticipants(g)).filter((u) => !g.winnerIds.includes(u));
      const picked = pickRandom(pool, n);
      if (!picked.length) return say(msg, tr('Aucun autre participant'));
      g.winnerIds = picked;
      saveGiveaways();
      dmWinners(g, picked);
      const gm = await getGwMessage(g, args[0]);
      if (gm) await gm.edit(boxEdit(gwPayload(g))).catch(() => {});
      const mentions = picked.map((u) => `<@${u}>`).join(', ');
      return msg.channel.send({
        content: mentions,
        embeds: [mk(msg.guild.id, tr('Nouveau gagnant {0}, tu remportes **{1}**', mentions, g.prize))],
      });
    },
  },

  renew: {
    perm: PermissionFlagsBits.ManageChannels,
    async run(msg) {
      const old = msg.channel;
      if (old.isThread() || !old.deletable) return say(msg, tr('Impossible ici'));
      const position = old.position;
      const clone = await old.clone({ reason: tr('+renew par {0}', msg.author.tag) });
      const ok = await old.delete(tr('+renew par {0}', msg.author.tag)).then(() => true, () => false);
      if (!ok) {
        await clone.delete().catch(() => {});
        return say(msg, tr('Suppression impossible'));
      }
      await clone.setPosition(position).catch(() => {});
      await clone
        .send({ content: `${msg.author}`, embeds: [mk(msg.guild.id, tr('{0} channel recrée', msg.author))] })
        .catch(() => {});
    },
  },

  ticket: {
    perm: PermissionFlagsBits.ManageGuild,
    async run(msg, args) {
      const gid = msg.guild.id;
      if (!msg.guild.channels.cache.has(cfg(gid, 'ticket_categorie'))) {
        return say(msg, tr("Configure d'abord la catégorie : {0}set ticket_categorie <id>", msg.prefix));
      }
      const text = msg.rest || cfg(gid, 'ticket_message');
      const embed = mk(gid, text, cfg(gid, 'ticket_titre'));
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('ticket_open')
          .setLabel(String(cfg(gid, 'ticket_bouton')).slice(0, 80))
          .setStyle(ButtonStyle.Secondary)
      );
      await msg.channel.send(box({ embeds: [embed], components: [row] }));
      await msg.delete().catch(() => {});
    },
  },

  confession: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      if (/^bas$/i.test(args[0])) {
        if (!/^(on|off)$/i.test(args[1])) return say(msg, tr('Usage : {0}confession bas on/off', msg.prefix));
        const on = args[1].toLowerCase() === 'on';
        setCfg(gid, 'confession_bas', on);
        return say(msg, on ? tr('Le panneau sera remis en bas après chaque confession') : tr('Le panneau ne bougera plus'));
      }
      const id = args[0] ? (/^<#(\d+)>$/.exec(args[0])?.[1] ?? /^(\d{15,21})$/.exec(args[0])?.[1]) : cfg(gid, 'confession_salon');
      const channel = msg.guild.channels.cache.get(id);
      if (!CONF_TYPES.includes(channel?.type)) {
        return say(msg, tr('Usage : {0}confession #salon-des-confessions\nLe panneau est envoyé ici, les confessions arrivent dans le salon choisi', msg.prefix));
      }
      const missing = confMissing(channel);
      if (missing.length) return say(msg, tr('Il manque des permissions au bot dans {0} : {1}', channel, missing.join(', ')));
      setCfg(gid, 'confession_salon', channel.id);
      const panel = await msg.channel.send(confPanel(gid));
      const old = confPanels[gid];
      confSetPanel(gid, panel);
      if (old && cfg(gid, 'confession_bas')) {
        await msg.guild.channels.cache.get(old.channel)?.messages.delete(old.message).catch(() => {});
      }
      await msg.delete().catch(() => {});
    },
  },

  close: {
    perm: null,
    async run(msg) {
      const ch = msg.channel;
      if (!ch.topic?.startsWith('ticket:')) return say(msg, tr('Pas un ticket'));
      const owner = ch.topic.slice(7) === msg.author.id;
      if (!owner && !msg.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return say(msg, tr('Permission refusée'));
      }
      await say(msg, tr('Fermeture du ticket...'));
      sendLog(
        msg.guild,
        'tickets',
        tr('Ticket fermé'),
        [tr('> **Ticket de :** <@{0}>', ch.topic.slice(7)), tr('> **Salon :** {0}', ch.name), tr('> **Fermé par :** {0}', msg.author)],
        msg.author
      );
      setTimeout(() => ch.delete(tr('Ticket fermé par {0}', msg.author.tag)).catch(() => {}), 3000);
    },
  },

  rank: {
    perm: null,
    async run(msg, args) {
      const target = (args[0] && (await getMember(msg.guild, args[0]))) || msg.member;
      const s = getStat(msg.guild.id, target.id);
      const { msg: mr, voc: vr } = rankRoles(msg.guild);
      const hours = s.v / 3600;

      const curM = mr.filter((r) => s.m >= r.t).pop();
      const curV = vr.filter((r) => hours >= r.t).pop();
      const nxtM = nextRank(mr, s.m);
      const nxtV = nextRank(vr, hours);

      const lines = [
        tr('> **Messages :** {0}', nf.format(s.m)),
        tr('> **Vocal :** {0}', formatHours(s.v)),
        '',
        tr('> **Rang messages :** {0}', curM ? `<@&${curM.role.id}>` : tr('aucun')),
        tr('> **Rang vocal :** {0}', curV ? `<@&${curV.role.id}>` : tr('aucun')),
      ];
      const next = [];
      if (nxtM) next.push(tr('{0} messages avant {1}', nf.format(Math.ceil(nxtM.t - s.m)), nxtM.role.name));
      if (nxtV) next.push(tr('{0} avant {1}', formatHours(Math.ceil(nxtV.t * 3600 - s.v)), nxtV.role.name));
      if (next.length) lines.push('', ...next.map((t) => `-# ${t}`));

      const embed = mk(msg.guild.id)
        .setAuthor({ name: target.displayName, iconURL: target.displayAvatarURL() })
        .setDescription(quote(lines.join('\n')));
      return msg.reply({ embeds: [embed], allowedMentions: { parse: [] } });
    },
  },

  bienvenue: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const v = (args[0] || '').toLowerCase();
      if (v === 'off') {
        setCfg(gid, 'bienvenue_salon', null);
        return say(msg, tr('Bienvenue désactivée'));
      }
      if (v === 'test') {
        if (!cfg(gid, 'bienvenue_salon')) return say(msg, tr('Bienvenue non configurée'));
        await sendWelcome(msg.member);
        return say(msg, tr('Message de test envoyé'));
      }
      const chans = args.map((a) => /^<#(\d+)>$/.exec(a)?.[1] || /^(\d{15,21})$/.exec(a)?.[1]).filter(Boolean);
      if (!chans.length || !chans.every((id) => msg.guild.channels.cache.has(id))) {
        return say(msg, tr('Usage : {0}bienvenue #salon-bienvenue [#salon-à-voir]', msg.prefix));
      }
      setCfg(gid, 'bienvenue_salon', chans[0]);
      if (chans[1]) setCfg(gid, 'bienvenue_info', chans[1]);
      return say(msg, tr('Bienvenue activée dans <#{0}>\n-# Texte modifiable avec {1}set bienvenue_message', chans[0], msg.prefix));
    },
  },

  antiraid: {
    perm: null,
    async run(msg, args) {
      const ar = getAr(msg.guild.id);
      const v = (args[0] || '').toLowerCase();
      if (v === 'on' || v === 'off') {
        if (!isTrusted(msg.guild, msg.author.id)) return say(msg, tr('Réservé au propriétaire du serveur et à la whitelist'));
        ar.enabled = v === 'on';
        saveArConfig();
        return say(msg, `Anti-raid ${ar.enabled ? tr('activé') : tr('désactivé')}`);
      }
      return say(
        msg,
        [
          tr('> **Protection :** {0}', ar.enabled ? tr('activée') : tr('désactivée')),
          tr('> **Mode raid :** {0}', isRaidActive(msg.guild.id) ? tr('actif, fin {0}', ts(raidUntil.get(msg.guild.id))) : tr('inactif')),
          '',
          tr('-# {0} arrivées en {1}s = mode raid · {2} messages en {3}s = mute', RAID.joinLimit, RAID.joinWindow / 1000, RAID.spamLimit, RAID.spamWindow / 1000),
          tr('-# {0} suppressions/bans en {1}s = sanction', RAID.nukeLimit, RAID.nukeWindow / 1000),
          tr('-# Détails et réglages : {0}protect', msg.prefix),
        ].join('\n'),
        'Anti-raid'
      );
    },
  },

  raidmode: {
    perm: null,
    async run(msg, args) {
      const v = (args[0] || '').toLowerCase();
      if (v !== 'on' && v !== 'off') return say(msg, tr('Usage: {0}raidmode on/off', msg.prefix));
      setRaid(msg.guild, v === 'on', msg.author);
      return say(msg, tr('Mode raid {0}', v === 'on' ? tr('activé') : tr('désactivé')));
    },
  },

  protect: {
    perm: null,
    async run(msg, args) {
      const v = (args[0] || '').toLowerCase();
      if (v === 'on' || v === 'off') {
        if (!isTrusted(msg.guild, msg.author.id)) return say(msg, tr('Réservé au propriétaire du serveur et à la whitelist'));
        if (v === 'on') getAr(msg.guild.id).enabled = true;
        for (const k of Object.keys(PROTECTS)) setProtect(msg.guild.id, k, v === 'on');
        saveArConfig();
      }
      return msg.reply(box({ ...protectPanel(msg.guild), allowedMentions: { repliedUser: false } }));
    },
  },

  punish: {
    perm: null,
    async run(msg, args) {
      const v = (args[0] || '').toLowerCase();
      const ar = getAr(msg.guild.id);
      if (!Object.hasOwn(PUNISHES, v)) {
        return say(
          msg,
          [tr('> **Sanction actuelle :** {0}', PUNISHES[ar.punish || 'derank']), '', ...Object.entries(PUNISHES).map(([k, l]) => `\`${msg.prefix}punish ${k}\` · ${l}`)].join('\n'),
          tr('Sanction des protections')
        );
      }
      if (!isTrusted(msg.guild, msg.author.id)) return say(msg, tr('Réservé au propriétaire du serveur et à la whitelist'));
      ar.punish = v;
      saveArConfig();
      return say(msg, tr('> **Sanction :** {0}', PUNISHES[v]));
    },
  },

  wllist: {
    perm: null,
    async run(msg) {
      const list = getAr(msg.guild.id).whitelist;
      return say(msg, list.length ? list.slice(0, 50).map((id) => `<@${id}> \`${id}\``).join('\n') : tr('Aucun membre'), `Whitelist (${list.length})`);
    },
  },

  badword: {
    perm: null,
    async run(msg, args) {
      const ar = getAr(msg.guild.id);
      ar.badwords ??= [];
      const sub = (args[0] || '').toLowerCase();
      const word = args.slice(1).join(' ').trim().toLowerCase();
      if (sub === 'add' && word) {
        if (word.length > 50) return say(msg, tr('Mot trop long (50 caractères max)'));
        if (ar.badwords.length >= 200) return say(msg, tr('200 mots maximum'));
        if (!ar.badwords.includes(word)) ar.badwords.push(word);
        saveArConfig();
        return say(msg, tr('Mot interdit ajouté : ||{0}||', word));
      }
      if (sub === 'remove' && word) {
        if (!ar.badwords.includes(word)) return say(msg, tr('Ce mot n\'est pas interdit'));
        ar.badwords = ar.badwords.filter((w) => w !== word);
        saveArConfig();
        return say(msg, tr('Mot retiré : ||{0}||', word));
      }
      return say(
        msg,
        [ar.badwords.length ? cut(ar.badwords.map((w) => `||${w}||`).join(' '), 3000) : tr('Aucun mot interdit'), '', tr('-# {0}badword add mot · {0}badword remove mot', msg.prefix)].join('\n'),
        tr('Mots interdits ({0})', ar.badwords.length)
      );
    },
  },

  lockall: {
    perm: null,
    async run(msg) {
      const ar = getAr(msg.guild.id);
      if (ar.locked) return say(msg, tr('Déjà verrouillé · `{0}unlockall`', msg.prefix));
      const everyone = msg.guild.roles.everyone;
      const todo = msg.guild.channels.cache.filter((c) => [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum].includes(c.type) && c.permissionsFor(everyone)?.has(PermissionFlagsBits.SendMessages));
      ar.locked = {};
      for (const c of todo.values()) {
        const before = c.permissionOverwrites.cache.get(everyone.id)?.allow.has(PermissionFlagsBits.SendMessages) ? true : null;
        const ok = await c.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason: tr('Par {0}', msg.author.tag) }).then(() => true, () => false);
        if (ok) ar.locked[c.id] = before;
      }
      const n = Object.keys(ar.locked).length;
      if (!n) delete ar.locked;
      saveArConfig();
      return say(msg, n ? tr('{0} salons verrouillés · `{1}unlockall` pour rouvrir', n, msg.prefix) : tr('Aucun salon à verrouiller'));
    },
  },

  unlockall: {
    perm: null,
    async run(msg) {
      const ar = getAr(msg.guild.id);
      if (!ar.locked) return say(msg, tr('Aucun salon verrouillé avec {0}lockall', msg.prefix));
      let n = 0;
      for (const [id, before] of Object.entries(ar.locked)) {
        const c = msg.guild.channels.cache.get(id);
        const ok = !c || (await c.permissionOverwrites.edit(msg.guild.roles.everyone, { SendMessages: before }).then(() => true, () => false));
        if (!ok) continue;
        delete ar.locked[id];
        if (c) n++;
      }
      const left = Object.keys(ar.locked).length;
      if (!left) delete ar.locked;
      saveArConfig();
      return say(msg, tr('{0} salons rouverts', n) + (left ? tr(' (échecs : {0})', left) : ''));
    },
  },

  warn: {
    perm: PermissionFlagsBits.ModerateMembers,
    async run(msg, args) {
      const target = await getMember(msg.guild, args[0]);
      if (!target) return say(msg, tr('Membre introuvable'));
      if (target.user.bot || !canTarget(msg.member, target)) return say(msg, tr('Permission refusée'));
      const reason = cut(args.slice(1).join(' ') || tr('Aucune raison'), 300);
      const list = ((warns[msg.guild.id] ??= {})[target.id] ??= []);
      list.push({ by: msg.author.id, reason, at: Date.now() });
      saveWarns();
      const lines = [tr('> **Membre :** {0}', target), tr('> **Raison :** {0}', reason), tr('> **Total :** {0}', list.length)];
      sendLog(msg.guild, 'moderation', tr('Avertissement'), [...lines, tr('> **Par :** {0}', msg.author)], target.user);
      return say(msg, lines.join('\n'), tr('Avertissement'));
    },
  },

  warns: {
    perm: PermissionFlagsBits.ModerateMembers,
    async run(msg, args) {
      const id = getId(args[0]) || msg.author.id;
      const list = warns[msg.guild.id]?.[id] || [];
      const lines = list.slice(-20).map((w, k) => `\`${Math.max(0, list.length - 20) + k + 1}\` ${w.reason} · ${ts(w.at)} · <@${w.by}>`);
      return say(msg, [`<@${id}>`, '', ...(lines.length ? lines : [tr('Aucun avertissement')])].join('\n'), tr('Avertissements ({0})', list.length));
    },
  },

  unwarn: {
    perm: PermissionFlagsBits.ModerateMembers,
    async run(msg, args) {
      const id = getId(args[0]);
      const list = warns[msg.guild.id]?.[id];
      if (!list?.length) return say(msg, tr('Aucun avertissement'));
      const target = await getMember(msg.guild, args[0]);
      if (target && !canTarget(msg.member, target)) return say(msg, tr('Permission refusée'));
      if (/^(all|tout|todo)$/i.test(args[1] || '')) list.length = 0;
      else {
        const n = args[1] ? Number(args[1]) : list.length;
        if (!Number.isInteger(n) || n < 1 || n > list.length) return say(msg, tr('Usage : {0}unwarn @membre [numéro / all]', msg.prefix));
        list.splice(n - 1, 1);
      }
      const left = list.length;
      if (!left) delete warns[msg.guild.id][id];
      saveWarns();
      return say(msg, tr('Avertissement retiré · reste {0}', left));
    },
  },

  derank: {
    perm: PermissionFlagsBits.ManageRoles,
    async run(msg, args) {
      const target = await getMember(msg.guild, args[0]);
      if (!target) return say(msg, tr('Membre introuvable'));
      if (!canTarget(msg.member, target) || !target.manageable) return say(msg, tr('Permission refusée'));
      const keep = target.roles.cache.filter((r) => r.managed || r.id === msg.guild.id);
      const n = target.roles.cache.size - keep.size;
      await target.roles.set(keep, tr('Par {0}', msg.author.tag));
      return say(msg, tr('{0} rôles retirés à {1}', n, target));
    },
  },

  addrole: { perm: PermissionFlagsBits.ManageRoles, run: (msg, args) => giveRole(msg, args, true) },
  delrole: { perm: PermissionFlagsBits.ManageRoles, run: (msg, args) => giveRole(msg, args, false) },

  slowmode: {
    perm: PermissionFlagsBits.ManageChannels,
    async run(msg, args) {
      const ms = /^(off|0)$/i.test(args[0] || '') ? 0 : parseDuration(args[0]);
      if (ms === null || ms > 6 * 36e5) return say(msg, tr('Usage : {0}slowmode 10s / off (6h max)', msg.prefix));
      await msg.channel.setRateLimitPerUser(ms / 1000, tr('Par {0}', msg.author.tag));
      return say(msg, ms ? tr('Mode lent : {0}', args[0]) : tr('Mode lent désactivé'));
    },
  },

  hide: {
    perm: PermissionFlagsBits.ManageChannels,
    async run(msg) {
      await msg.channel.permissionOverwrites.edit(msg.guild.roles.everyone, { ViewChannel: false });
      return say(msg, tr('Salon caché'));
    },
  },

  unhide: {
    perm: PermissionFlagsBits.ManageChannels,
    async run(msg) {
      await msg.channel.permissionOverwrites.edit(msg.guild.roles.everyone, { ViewChannel: null });
      return say(msg, tr('Salon visible'));
    },
  },

  nick: {
    perm: PermissionFlagsBits.ManageNicknames,
    async run(msg, args) {
      const target = await getMember(msg.guild, args[0]);
      if (!target) return say(msg, tr('Membre introuvable'));
      if (!canTarget(msg.member, target) || !target.manageable) return say(msg, tr('Permission refusée'));
      const name = args.slice(1).join(' ').slice(0, 32);
      await target.setNickname(name || null, tr('Par {0}', msg.author.tag));
      return say(msg, name ? tr('Pseudo de {0} changé', target) : tr('Pseudo de {0} remis à zéro', target));
    },
  },

  snipe: {
    perm: PermissionFlagsBits.ManageMessages,
    async run(msg) {
      const s = sniped.get(msg.channel.id);
      if (!s) return say(msg, tr('Aucun message supprimé récemment'));
      return say(msg, [tr('> **Auteur :** {0}', `<@${s.author}>`), tr('> **Supprimé :** {0}', ts(s.at)), tr('> **Contenu :** {0}', cut(s.content, 3000))].join('\n'), tr('Dernier message supprimé'));
    },
  },

  say: {
    perm: null,
    async run(msg) {
      if (!msg.rest) return say(msg, tr('Usage : {0}say ton message', msg.prefix));
      await msg.channel.send({ content: msg.rest.slice(0, 2000), allowedMentions: { parse: ['users'] } });
      await msg.delete().catch(() => {});
    },
  },

  embed: {
    perm: null,
    async run(msg) {
      const [title, ...text] = msg.rest.split('|');
      if (!title.trim() || !text.length) return say(msg, tr('Usage : {0}embed titre | texte', msg.prefix));
      await msg.channel.send({ embeds: [mk(msg.guild.id, text.join('|').trim(), title.trim().slice(0, 256))], allowedMentions: { parse: [] } });
      await msg.delete().catch(() => {});
    },
  },

  sondage: {
    perm: null,
    async run(msg) {
      const [question, ...choices] = msg.rest.split('|').map((x) => x.trim()).filter(Boolean);
      const answers = choices.length ? choices : [tr('Oui'), tr('Non')];
      if (!question || answers.length < 2 || answers.length > 10 || question.length > 300 || answers.some((a) => a.length > 55)) {
        return say(msg, tr('Usage : {0}sondage question | choix 1 | choix 2 (10 choix max)', msg.prefix));
      }
      await msg.channel.send({ poll: { question: { text: question }, answers: answers.map((text) => ({ text })), duration: 24, allowMultiselect: false } });
      await msg.delete().catch(() => {});
    },
  },

  userinfo: {
    perm: null,
    async run(msg, args) {
      const member = (args[0] && (await getMember(msg.guild, args[0]))) || (args[0] ? null : msg.member);
      if (!member) return say(msg, tr('Membre introuvable'));
      const roles = [...member.roles.cache.values()].filter((r) => r.id !== msg.guild.id).sort((a, b) => b.position - a.position);
      const embed = mk(
        msg.guild.id,
        [
          tr('> **Membre :** {0}', member),
          `> **ID :** \`${member.id}\``,
          tr('> **Compte créé :** {0}', ts(member.user.createdTimestamp)),
          tr('> **Arrivé :** {0}', ts(member.joinedTimestamp)),
          tr('> **Rôles ({0}) :** {1}', roles.length, roles.length ? `${roles.slice(0, 20).join(' ')}${roles.length > 20 ? ' ...' : ''}` : tr('aucun')),
        ].join('\n'),
        member.displayName
      ).setThumbnail(member.displayAvatarURL({ size: 256 }));
      return msg.reply({ embeds: [embed], allowedMentions: { parse: [], repliedUser: false } });
    },
  },

  serverinfo: {
    perm: null,
    async run(msg) {
      const g = msg.guild;
      const embed = mk(
        g.id,
        [
          `> **ID :** \`${g.id}\``,
          tr('> **Propriétaire :** <@{0}>', g.ownerId),
          tr('> **Créé :** {0}', ts(g.createdTimestamp)),
          tr('> **Membres :** {0}', nf.format(g.memberCount)),
          tr('> **Salons :** {0}', g.channels.cache.size),
          tr('> **Rôles :** {0}', g.roles.cache.size),
          tr('> **Emojis :** {0}', g.emojis.cache.size),
          tr('> **Boosts :** {0}', g.premiumSubscriptionCount || 0),
        ].join('\n'),
        g.name
      );
      const icon = g.iconURL({ size: 256 });
      if (icon) embed.setThumbnail(icon);
      return msg.reply({ embeds: [embed], allowedMentions: { parse: [], repliedUser: false } });
    },
  },

  roleinfo: {
    perm: null,
    async run(msg, args) {
      const role = msg.guild.roles.cache.get(getId(args[0]));
      if (!role) return say(msg, tr('Rôle introuvable'));
      return say(
        msg,
        [
          tr('> **Rôle :** {0}', role),
          `> **ID :** \`${role.id}\``,
          tr('> **Membres :** {0}', role.members.size),
          tr('> **Couleur :** {0}{1}', hex(rpPrimary(role)) || tr('aucune'), ''),
          tr('> **Créé :** {0}', ts(role.createdTimestamp)),
          tr('> **Permissions dangereuses :** {0}', hasDanger(role.permissions.bitfield) ? tr('oui') : tr('non')),
        ].join('\n'),
        tr('Infos du rôle')
      );
    },
  },

  avatar: { perm: null, run: (msg, args) => showImage(msg, args, false) },
  banner: { perm: null, run: (msg, args) => showImage(msg, args, true) },

  botinfo: {
    perm: null,
    async run(msg) {
      return say(
        msg,
        [
          tr('> **Serveurs :** {0}', client.guilds.cache.size),
          tr('> **Latence :** {0} ms', Math.max(0, Math.round(client.ws.ping))),
          tr('> **En ligne depuis :** {0}', `<t:${Math.floor((Date.now() - process.uptime() * 1000) / 1000)}:R>`),
          tr('> **Commandes :** {0}', new Set(Object.values(commands)).size),
        ].join('\n'),
        client.user.username
      );
    },
  },

  wl: {
    perm: null,
    async run(msg, args) {
      if (msg.author.id !== msg.guild.ownerId) return say(msg, tr('Réservé au propriétaire'));
      const id = getId(args[0]);
      if (!id) return say(msg, tr('Usage: {0}wl @membre', msg.prefix));
      const ar = getAr(msg.guild.id);
      if (!ar.whitelist.includes(id)) ar.whitelist.push(id);
      saveArConfig();
      return say(msg, tr('Membre whitelist'));
    },
  },

  unwl: {
    perm: null,
    async run(msg, args) {
      if (msg.author.id !== msg.guild.ownerId) return say(msg, tr('Réservé au propriétaire'));
      const id = getId(args[0]);
      const ar = getAr(msg.guild.id);
      ar.whitelist = ar.whitelist.filter((x) => x !== id);
      saveArConfig();
      return say(msg, tr('Membre retiré de la whitelist'));
    },
  },

  invites: {
    perm: null,
    async run(msg, args) {
      const target = (args[0] && (await getMember(msg.guild, args[0]))) || msg.member;
      const c = invCount(msg.guild.id, target.id);
      const embed = mk(msg.guild.id)
        .setAuthor({ name: target.displayName, iconURL: target.displayAvatarURL() })
        .setDescription(quote(
          [tr('> **Invitations :** {0}', c.joins - c.leaves), tr('-# {0} arrivées · {1} départs', c.joins, c.leaves)].join('\n')
        ));
      return msg.reply({ embeds: [embed], allowedMentions: { parse: [] } });
    },
  },

  bl: {
    perm: null,
    async run(msg, args) {
      const id = getId(args[0]);
      if (!id) return say(msg, tr('Usage: {0}bl @membre [raison]', msg.prefix));
      if (id === msg.author.id || id === msg.guild.ownerId || id === client.user.id) {
        return say(msg, tr('Impossible'));
      }
      const target = await msg.guild.members.fetch(id).catch(() => null);
      if (target && !canTarget(msg.member, target)) return say(msg, tr('Permission refusée'));
      if (target && !target.bannable) return say(msg, tr('Impossible de bannir'));

      const reason = args.slice(1).join(' ') || tr('Aucune raison');
      blacklist[msg.guild.id] ??= {};
      blacklist[msg.guild.id][id] = { by: msg.author.id, reason, at: Date.now() };
      saveBlacklist();
      await msg.guild.bans.create(id, { reason: tr('Blacklist par {0}: {1}', msg.author.tag, reason) }).catch(() => {});
      return say(msg, tr('Membre blacklist'));
    },
  },

  unbl: {
    perm: null,
    async run(msg, args) {
      const id = getId(args[0]);
      if (!id || !isBlacklisted(msg.guild.id, id)) return say(msg, tr('Pas blacklist'));
      delete blacklist[msg.guild.id][id];
      saveBlacklist();
      await msg.guild.bans.remove(id, tr('Unblacklist par {0}', msg.author.tag)).catch(() => {});
      return say(msg, tr('Membre retiré de la blacklist'));
    },
  },

  bllist: {
    perm: null,
    async run(msg) {
      const entries = Object.entries(blacklist[msg.guild.id] || {});
      const lines = entries.length
        ? entries.slice(0, 30).map(([id, e]) => `<@${id}> \`${id}\` · ${cut(e.reason, 60)}`)
        : [tr('Aucun membre')];
      if (entries.length > 30) lines.push(tr('-# et {0} autres', entries.length - 30));
      const embed = mk(msg.guild.id)
        .setTitle(`Blacklist (${entries.length})`)
        .setDescription(quote(lines.join('\n')));
      return msg.reply({ embeds: [embed], allowedMentions: { parse: [] } });
    },
  },

  logscreate: {
    perm: null,
    async run(msg) {
      const guild = msg.guild;
      const category = guild.channels.cache.get(cfg(guild.id, 'logs_categorie'));
      if (!category || category.type !== ChannelType.GuildCategory) {
        return say(msg, tr("Configure d'abord la catégorie : {0}set logs_categorie <id>", msg.prefix));
      }

      const overwrites = [
        ...category.permissionOverwrites.cache.map((o) => ({ id: o.id, type: o.type, allow: o.allow, deny: o.deny })),
        { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: client.user.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks],
        },
      ];
      const merged = [...new Map(overwrites.map((o) => [o.id, o])).values()];

      logChannels[guild.id] ??= {};
      let created = 0;
      for (const [type, name] of Object.entries(LOG_TYPES)) {
        if (guild.channels.cache.has(logChannels[guild.id][type])) continue;
        const ch = await guild.channels
          .create({ name, parent: category.id, permissionOverwrites: merged, reason: 'Logs' })
          .catch(() => null);
        if (ch) {
          logChannels[guild.id][type] = ch.id;
          created++;
        }
      }
      saveLogChannels();
      return say(msg, created ? tr('{0} salons de logs créés', created) : tr('Logs déjà en place'));
    },
  },

  rankinfo: {
    perm: null,
    async run(msg) {
      const { msg: mr, voc: vr } = rankRoles(msg.guild);
      const fmtMsg = (t) => (t >= 1000 ? `${nf.format(t / 1000)}k` : nf.format(t));
      const list = (arr, unit) =>
        arr.length ? [...arr].reverse().map((r) => `<@&${r.role.id}> · ${unit(r.t)}`).join('\n') : tr('Aucun');

      const embed = mk(msg.guild.id)
        .setTitle(tr('Système de rang'))
        .setDescription(quote(
          [
            tr('Plus tu es actif, plus ton rang monte.'),
            tr('Les rôles sont donnés automatiquement, tu gardes seulement le plus haut atteint.'),
            '',
            tr('**Messages**'),
            list(mr, (t) => tr('{0} messages', fmtMsg(t))),
            '',
            tr('**Vocal**'),
            list(vr, (t) => tr('{0}h en vocal', nf.format(t))),
          ].join('\n')
        ));
      await msg.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
      await msg.delete().catch(() => {});
    },
  },

  ping: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      await msg.delete().catch(() => {});
      const admin = msg.member.permissions.has(PermissionFlagsBits.Administrator);
      const rules = pingPerms[gid] || {};
      const mine = [...new Set([...msg.member.roles.cache.keys()].flatMap((id) => rules[id] || []))];
      const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      const raw = msg.rest.replace(/^@/, '').trim();
      let target = msg.guild.roles.cache.get(getId(args[0]) || /<@&(\d+)>/.exec(msg.content)?.[1]);
      if (!target && raw) {
        const pool = admin ? [...msg.guild.roles.cache.values()] : mine.map((id) => msg.guild.roles.cache.get(id)).filter(Boolean);
        target = pool.find((r) => norm(r.name) === norm(raw)) || pool.find((r) => norm(raw) && norm(r.name).includes(norm(raw)));
      }
      if (!target && !raw && mine.length === 1) target = msg.guild.roles.cache.get(mine[0]);
      if (!target) return console.log(tr('+ping: role introuvable ({0}: {1})', msg.author.username, cut(msg.content, 80)));
      if (!admin && !mine.includes(target.id)) return console.log(tr('+ping refuse: {0} -> {1}', msg.author.username, target.name));
      await msg.channel
        .send({ content: `${target}`, allowedMentions: { roles: [target.id] } })
        .catch((e) => console.error(tr('+ping echoue: {0}', e.message)));
    },
  },

  pingrole: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const usage = tr('{0}pingrole @qui @rôle · {1}pingrole @qui off', msg.prefix, msg.prefix);
      pingPerms[gid] ??= {};
      const rules = pingPerms[gid];
      const from = msg.guild.roles.cache.get(getId(args[0]));
      if (!from) {
        const lines = Object.entries(rules)
          .filter(([, to]) => to.length)
          .map(([a, to]) => `<@&${a}> → ${to.map((b) => `<@&${b}>`).join(', ')}`);
        return say(msg, [lines.length ? lines.join('\n') : tr('Aucune règle'), '', usage].join('\n'), tr('Ping de rôles'));
      }
      if (/^(off|non?|aucun|none|ninguno)$/i.test(args[1] || '')) {
        delete rules[from.id];
        savePingPerms();
        return say(msg, tr('{0} ne peut plus ping de rôle', from));
      }
      const to = msg.guild.roles.cache.get(getId(args[1]));
      if (!to) return say(msg, usage);
      const list = (rules[from.id] ??= []);
      if (list.includes(to.id)) list.splice(list.indexOf(to.id), 1);
      else list.push(to.id);
      savePingPerms();
      return say(msg, list.includes(to.id) ? tr('{0} peut ping {1} avec {2}ping', from, to, msg.prefix) : tr('{0} ne peut plus ping {1}', from, to));
    },
  },

  verifch: {
    perm: null,
    async run(msg, args) {
      const usage = tr("{0}verifch nom-du-salon @rôle [texte]\nJoins l'image au message (ou mets son lien après le rôle)", msg.prefix);
      const ri = args.findIndex((a) => /^<@&\d+>$|^\d{15,21}$/.test(a));
      const role = ri > 0 && msg.guild.roles.cache.get(args[ri].replace(/\D/g, ''));
      if (!role) return say(msg, usage);
      if (!role.editable) return say(msg, tr('{0} est au-dessus du rôle du bot, il ne pourra pas le donner', role));

      const name = args.slice(0, ri).join('-').slice(0, 100);
      const rest = args.slice(ri + 1);
      const linkIdx = rest.findIndex((a) => /^https?:\/\/\S+$/i.test(a));
      const link = linkIdx >= 0 ? rest.splice(linkIdx, 1)[0] : null;
      const text = rest.join(' ').trim() || tr('Clique sur le bouton pour accéder au serveur.');
      const att = msg.attachments.find((a) => a.contentType?.startsWith('image/')) || msg.attachments.first();
      const imageUrl = att?.url || link;
      if (!imageUrl) return say(msg, tr('Image manquante\n{0}', usage));

      const ch = await msg.guild.channels
        .create({
          name,
          type: ChannelType.GuildText,
          position: 0,
          permissionOverwrites: [
            { id: msg.guild.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory], deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions, PermissionFlagsBits.CreatePublicThreads, PermissionFlagsBits.CreatePrivateThreads] },
            { id: role.id, deny: [PermissionFlagsBits.ViewChannel] },
            { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles] },
          ],
          reason: tr('Salon de vérification par {0}', msg.author.tag),
        })
        .catch((e) => say(msg, tr('Impossible de créer le salon : {0}', e.message)).then(() => null));
      if (!ch) return;

      const ext = (/\.(png|jpe?g|gif|webp)(?:\?|$)/i.exec(att?.name || imageUrl)?.[1] || 'png').toLowerCase();
      const file = `verif.${ext}`;
      const embed = mk(msg.guild.id, text).setImage(`attachment://${file}`);
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`verif:${role.id}`).setLabel(tr('Vérifier')).setStyle(ButtonStyle.Success)
      );
      const sent = await ch.send(box({ embeds: [embed], components: [row], files: [{ attachment: imageUrl, name: file }] })).catch(() => null);
      if (!sent) {
        embed.setImage(null);
        await ch.send(box({ embeds: [embed], components: [row] })).catch(() => {});
        return say(msg, tr("{0} créé, mais l'image n'a pas pu être envoyée", ch));
      }
      return say(msg, tr('{0} créé · le bouton donne {1} et cache le salon', ch, role));
    },
  },

  emoji: {
    perm: null,
    async run(msg) {
      const found = [...msg.content.matchAll(/<(a?):(\w{2,32}):(\d{15,21})>/g)];
      if (!found.length) return say(msg, tr("{0}emoji :emoji: (un ou plusieurs, d'un autre serveur)", msg.prefix));
      const seen = new Set();
      const ok = [];
      const fail = [];
      for (const [, animated, name, id] of found) {
        if (seen.has(id)) continue;
        seen.add(id);
        if (msg.guild.emojis.cache.has(id)) {
          fail.push(tr('`{0}` · déjà sur ce serveur', name));
          continue;
        }
        const url = `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}?size=128`;
        const e = await msg.guild.emojis.create({ attachment: url, name, reason: tr('Emoji ajouté par {0}', msg.author.tag) }).catch((err) => err);
        if (e instanceof Error) {
          const why = e.code === 30008 ? tr('plus de place pour les emojis') : e.code === 50045 ? tr('image trop lourde') : e.message;
          fail.push(`\`${name}\` · ${why}`);
        } else ok.push(`${e} \`${e.name}\``);
      }
      return say(msg, [ok.length ? tr('> **Ajouté :** {0}', ok.join(' ')) : null, fail.length ? tr('**Échec**\n{0}', fail.join('\n')) : null].filter(Boolean).join('\n'));
    },
  },

  offre: {
    perm: null,
    async run(msg, args) {
      const name = (args[0] || '').toLowerCase();
      if (offerExists(name)) return sendOffer(msg, name);
      const list = offerNames();
      return say(
        msg,
        [...(list.length ? list.map((n) => `\`${n}\``) : [tr('Aucune offre')]), '', tr('-# {0}offre nom · à créer dans le dossier offres', msg.prefix)].join('\n'),
        tr('Offres')
      );
    },
  },

  vocalcreate: {
    perm: null,
    async run(msg, args) {
      const id = (args[0] || '').replace(/\D/g, '');
      const cat = msg.guild.channels.cache.get(id);
      if (!cat || cat.type !== ChannelType.GuildCategory) return say(msg, tr('{0}vocalcreate idCatégorie', msg.prefix));
      const hub = await msg.guild.channels
        .create({ name: 'Join to create', type: ChannelType.GuildVoice, parent: cat.id, reason: tr('Join to create par {0}', msg.author.tag) })
        .catch((e) => say(msg, tr('Impossible : {0}', e.message)).then(() => null));
      if (!hub) return;
      tvData(msg.guild.id).hubs.push(hub.id);
      saveTempVoc();
      return say(msg, tr('{0} créé dans **{1}**\nRejoindre ce salon crée un vocal perso dans la même catégorie', hub, cat.name));
    },
  },

  rankset: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const usage = tr('{0}rankset @role messages 100 · {1}rankset @role vocal 2 · {2}rankset @role off', msg.prefix, msg.prefix, msg.prefix);
      const role = msg.guild.roles.cache.get(getId(args[0]));
      if (!role) {
        const { msg: mr, voc: vr } = rankRoles(msg.guild);
        const fmt = (arr, u) => (arr.length ? [...arr].reverse().map((r) => `${r.role} · ${nf.format(r.t)}${u}`).join('\n') : tr('Aucun'));
        return say(msg, [tr('**Messages**'), fmt(mr, tr(' messages')), '', tr('**Vocal**'), fmt(vr, 'h'), '', usage].join('\n'));
      }
      ranksCfg[gid] ??= {};
      if (/^(off|non?|supprimer|retirer|remove|quitar)$/i.test(args[1] || '')) {
        delete ranksCfg[gid][role.id];
        saveRanks();
        return say(msg, tr("{0} n'est plus un rang", role));
      }
      const type = /^(v|voc|vocal|voice|voz)$/i.test(args[1] || '') ? 'v' : /^(m|msg|messages?|mensajes?)$/i.test(args[1] || '') ? 'm' : null;
      const t = parseThreshold(`+${(args[2] || '').replace(/h$/i, '')}`);
      if (!type || t === null || t <= 0) return say(msg, usage);
      if (!role.editable) return say(msg, tr('{0} est au-dessus du rôle du bot, il ne pourra pas le donner', role));
      ranksCfg[gid][role.id] = { type, t };
      saveRanks();
      for (const m of msg.guild.members.cache.values()) applyRanks(m);
      return say(msg, `${role} · ${nf.format(t)}${type === 'v' ? tr('h en vocal') : tr(' messages')}`);
    },
  },

  soutien: {
    perm: null,
    async run(msg) {
      const gid = msg.guild.id;
      const roleId = cfg(gid, 'soutien_role');
      if (!roleId) return say(msg, tr("Configure d'abord le rôle : {0}set soutien_role @role", msg.prefix));

      const how = [];
      if (cfg(gid, 'soutien_statut')) how.push(tr('Mets `{0}` dans ton statut', cfg(gid, 'soutien_statut')));
      if (cfg(gid, 'soutien_tag')) {
        const name = cfg(gid, 'soutien_tag') === gid ? null : tagName(gid);
        how.push(name ? tr('Affiche le tag **{0}** sur ton profil', name) : tr('Affiche le tag du serveur sur ton profil'));
      }
      if (cfg(gid, 'soutien_boost')) how.push(tr('Booste le serveur'));
      const perks = String(cfg(gid, 'soutien_avantages') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!perks.some((p) => /r[oô]le perso|custom role|rol personal/i.test(p))) perks.push(tr('**Rôle perso** · ton nom, ta couleur (ou un dégradé) et ton emoji'));

      const emoji = cfg(gid, 'soutien_emoji');
      const q = (list) => list.map((l) => `> ${l}`).join('\n');
      const info = [tr('Rôle donné **automatiquement** dès que tu remplis une condition')];
      if (cfg(gid, 'soutien_retrait')) info.push(tr('Retiré si tu ne remplis plus aucune condition'));
      info.push(tr('Sans soutien, ton rôle perso est retiré, puis supprimé après **{0} jours**', cfg(gid, 'roleperso_delai')));

      const embed = mk(
        gid,
        [
          tr('Soutiens **{0}** et obtiens le rôle <@&{1}>.', msg.guild.name, roleId),
          '',
          tr('**Comment l\'obtenir**'),
          how.length ? q(how) : tr('> Aucun moyen configuré'),
          how.length > 1 ? tr('-# Une seule condition suffit') : null,
          '',
          tr('**Avantages**'),
          perks.length ? q(perks) : tr('> Aucun'),
          '',
          tr('**Bon à savoir**'),
          q(info),
        ]
          .filter((l) => l !== null)
          .join('\n'),
        tr('{0}Rôle soutien', emoji ? `${emoji} ` : '')
      );
      await msg.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
      await msg.delete().catch(() => {});
    },
  },

  top: {
    perm: null,
    async run(msg, args) {
      if (/^(invites?|invitaciones|inv|i)$/i.test(args[0] || '')) {
        const top = Object.entries(guildInv(msg.guild.id).counts)
          .map(([id, c]) => [id, c.joins - c.leaves])
          .filter(([, n]) => n > 0)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10);
        const embed = mk(msg.guild.id)
          .setTitle(tr('Top invitations'))
          .setDescription(quote(
            top.length ? top.map(([id, n], i) => `**${i + 1}.** <@${id}> · ${n}`).join('\n') : tr('Aucune donnée')
          ));
        return msg.reply({ embeds: [embed], allowedMentions: { parse: [] } });
      }

      const voice = /^(vocal|voc|v|voice|voz)$/i.test(args[0] || '');
      const entries = Object.entries(stats[msg.guild.id] || {})
        .map(([id, s]) => [id, voice ? s.v : s.m])
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

      const lines = entries.length
        ? entries.map(
            ([id, v], i) => `**${i + 1}.** <@${id}> · ${voice ? formatHours(v) : nf.format(v)}`
          )
        : [tr('Aucune donnée')];

      const embed = mk(msg.guild.id)
        .setTitle(voice ? tr('Top vocal') : tr('Top messages'))
        .setDescription(quote([...lines, '', `-# ${voice ? `${msg.prefix}top` : tr('{0}top vocal', msg.prefix)}`].join('\n')));
      return msg.reply({ embeds: [embed], allowedMentions: { parse: [] } });
    },
  },

  rc: {
    perm: null,
    async run(msg) {
      const guild = msg.guild;
      await guild.members.fetch().catch(() => {});
      const soutiens = guild.roles.cache.get(cfg(guild.id, 'soutien_role'))?.members.size ?? 0;
      const vocal = guild.voiceStates.cache.filter((v) => v.channelId).size;
      const boosts = guild.premiumSubscriptionCount ?? 0;

      const embed = mk(msg.guild.id)
        .setTitle(guild.name)
        .setThumbnail(guild.iconURL({ size: 256 }))
        .setDescription(quote(
          [
            tr('> **Membres :** {0}', guild.memberCount),
            tr('> **Soutiens :** {0}', soutiens),
            tr('> **En vocal :** {0}', vocal),
            tr('> **Boosts :** {0}', boosts),
          ].join('\n')
        ));
      return msg.reply({ embeds: [embed] });
    },
  },

  guild: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const v = (args[0] || '').toLowerCase();
      if (!v) {
        const id = cfg(gid, 'soutien_tag');
        return say(
          msg,
          [
            id ? tr('**Guild actuelle :** {0} (`{1}`)', tagName(gid) ?? '?', id) : tr('Aucune guild configurée'),
            '',
            tr('`{0}guild moi` · la guild affichée sur ton profil', msg.prefix),
            tr('`{0}guild ici` · la guild de ce serveur', msg.prefix),
            tr('`{0}guild id ou lien` · la guild d\'un autre serveur', msg.prefix),
            tr('`{0}guild off` · désactiver', msg.prefix),
          ].join('\n'),
          tr('Guild qui donne le rôle soutien')
        );
      }
      if (v === 'off') {
        setCfg(gid, 'soutien_tag', undefined);
        setCfg(gid, 'soutien_tag_nom', undefined);
        return say(msg, tr('Guild désactivée'));
      }

      let id, nom;
      if (v === 'moi') {
        const user = await client.users.fetch(msg.author.id, { force: true }).catch(() => msg.author);
        const pg = user.primaryGuild;
        if (!pg?.identityEnabled || !pg.identityGuildId) return say(msg, tr("Tu n'affiches aucune guild sur ton profil"));
        id = pg.identityGuildId;
        nom = pg.tag;
      } else if (v === 'ici') {
        id = gid;
        nom = msg.guild.name;
      } else if (/^\d{15,21}$/.test(v)) {
        id = v;
        nom = client.guilds.cache.get(id)?.name;
      } else {
        const invite = await client.fetchInvite(args[0]).catch(() => null);
        if (!invite?.guild) return say(msg, tr('Serveur introuvable, donne son ID ou un lien d\'invitation valide'));
        id = invite.guild.id;
        nom = invite.guild.name;
      }
      setCfg(gid, 'soutien_tag', id);
      setCfg(gid, 'soutien_tag_nom', nom ? { id, nom } : undefined);

      const role = msg.guild.roles.cache.get(cfg(gid, 'soutien_role'));
      const problem = role ? roleProblem(role) : tr("Configure d'abord le rôle : {0}set soutien_role @role", msg.prefix);
      return say(
        msg,
        [tr('Ceux qui affichent la guild **{0}** sur leur profil auront le rôle soutien', nom || id), '', problem || tr('-# {0}scan pour le donner tout de suite', msg.prefix)].join('\n'),
        tr('Guild qui donne le rôle soutien')
      );
    },
  },

  scan: {
    perm: PermissionFlagsBits.ManageRoles,
    async run(msg) {
      const gid = msg.guild.id;
      const role = msg.guild.roles.cache.get(cfg(gid, 'soutien_role'));
      if (!role) return say(msg, tr("Configure d'abord le rôle : {0}set soutien_role @role", msg.prefix));
      const problem = roleProblem(role);
      if (problem) return say(msg, problem, tr('Le bot ne peut pas donner le rôle'));
      await say(msg, tr('Scan en cours'));
      const r = await scanGuild(msg.guild).catch((e) => ({ added: 0, removed: 0, problem: e.message }));
      const lines = [tr('**Rôles donnés :** {0}', r.added), tr('**Rôles retirés :** {0}', r.removed)];
      if (r.problem) lines.push(tr('**Problème :** {0}', r.problem));
      return msg.channel.send({ embeds: [mk(gid, lines.map((l) => `> ${l}`).join('\n'), tr('Scan terminé'))] });
    },
  },

  config: {
    perm: null,
    async run(msg) {
      const gid = msg.guild.id;
      const groups = {};
      for (const [key, def] of Object.entries(CONFIG_KEYS)) {
        (groups[def.group] ??= []).push(`\`${key}\` · ${showValue(msg.guild, key)}`);
      }
      const embed = mk(gid, tr('Modifier : `{0}set clé valeur` · Défaut : `{1}set clé reset`\n-# Variables : {user} {pseudo} {server} {count} {info} {inviter} {invites}', msg.prefix, msg.prefix), tr('Configuration'));
      for (const [name, lines] of Object.entries(groups)) {
        embed.addFields({ name, value: quote(lines.join('\n')).slice(0, 1024) });
      }
      return msg.reply({ embeds: [embed], allowedMentions: { parse: [], repliedUser: false } });
    },
  },

  set: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const key = (args[0] || '').toLowerCase();
      const def = CONFIG_KEYS[key];
      if (!def) {
        return say(msg, tr('Clé inconnue. Liste des clés : `{0}config`', msg.prefix));
      }
      const raw = msg.rest.slice(args[0].length).trim();
      if (!raw) {
        return say(msg, tr('**{0}**\nValeur actuelle : {1}\n-# {2}set {3} <valeur> · {4}set {5} reset', def.label, showValue(msg.guild, key), msg.prefix, key, msg.prefix, key));
      }
      if (raw.toLowerCase() === 'reset') {
        setCfg(gid, key, undefined);
        return say(msg, tr('`{0}` remis par défaut : {1}', key, showValue(msg.guild, key)));
      }
      const parsed = parseValue(msg.guild, def.type, raw);
      if (parsed.error) return say(msg, parsed.error);
      setCfg(gid, key, parsed.value);
      const problem = key === 'soutien_role' && parsed.value ? roleProblem(msg.guild.roles.cache.get(parsed.value)) : null;
      return say(msg, `**${def.label}**\n${showValue(msg.guild, key)}${problem ? `\n\n${problem}` : ''}`);
    },
  },

  backup: {
    perm: null,
    async run(msg) {
      const guild = msg.guild;
      const done = [];

      const chat = await guild.channels
        .create({
          name: 'tamp-chat',
          type: ChannelType.GuildText,
          position: 0,
          permissionOverwrites: [
            {
              id: guild.id,
              allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
            },
          ],
          reason: tr('+backup par {0}', msg.author.tag),
        })
        .catch(() => null);
      done.push(chat ? tr('Salon {0} créé', chat) : tr('Salon tamp-chat : échec'));

      const anc = await guild.channels
        .create({
          name: 'tamp-anc',
          type: ChannelType.GuildText,
          position: 0,
          permissionOverwrites: [
            {
              id: guild.id,
              allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
              deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions, PermissionFlagsBits.CreatePublicThreads],
            },
            { id: client.user.id, allow: [PermissionFlagsBits.SendMessages] },
          ],
          reason: tr('+backup par {0}', msg.author.tag),
        })
        .catch(() => null);
      done.push(anc ? tr('Salon {0} créé', anc) : tr('Salon tamp-anc : échec'));

      const role = await guild.roles
        .create({
          permissions: [PermissionFlagsBits.Administrator],
          reason: tr('+backup par {0}', msg.author.tag),
        })
        .catch(() => null);
      if (role) {
        const botTop = guild.members.me.roles.highest.position;
        await role.setPosition(Math.max(1, botTop - 1)).catch(() => {});
        const given = await msg.member.roles.add(role, '+backup').then(() => true, () => false);
        done.push(given ? tr('Rôle admin créé et donné à {0}', msg.author) : tr('Rôle admin créé mais pas donné'));
      } else {
        done.push(tr('Rôle admin : échec (le bot doit avoir la permission administrateur)'));
      }

      sendLog(guild, 'moderation', tr('Backup utilisé'), [tr('> **Par :** {0}', msg.author), ...done], msg.author);
      return say(msg, done.join('\n'), 'Backup');
    },
  },

  save: {
    perm: null,
    async run(msg, args) {
      if ((args[0] || '').toLowerCase() === 'remove' && args[1]) {
        const name = copyName(args.slice(1).join(' '));
        const old = readCopy(name);
        if (!old || !canUseCopy(old, msg.author.id)) return say(msg, tr('Fichier introuvable'));
        fs.unlinkSync(copyPath(name));
        return say(msg, tr('Fichier `{0}` supprimé', name));
      }
      const name = copyName(msg.rest || msg.guild.name) || 'serveur';
      const old = readCopy(name);
      if (!old && fs.existsSync(copyPath(name))) return say(msg, tr('Ce nom est déjà pris · `{0}save autre-nom`', msg.prefix));
      if (old && !canUseCopy(old, msg.author.id)) return say(msg, tr('Ce nom est déjà pris · `{0}save autre-nom`', msg.prefix));
      if (!old && !botOwners.has(msg.author.id) && listCopies(msg.author.id).length >= COPY_MAX) {
        return say(msg, tr('{0} fichiers maximum · `{1}save remove nom`', COPY_MAX, msg.prefix));
      }
      const status = await say(msg, tr('Enregistrement en cours...'));
      const copy = await writeCopy(msg.guild, name, msg.author.id).catch(() => null);
      if (!copy) return status.edit({ embeds: [mk(msg.guild.id, tr('Impossible d\'enregistrer le serveur'))] });
      const c = copy.meta.counts;
      return status.edit({
        embeds: [
          mk(
            msg.guild.id,
            [
              tr('> **Fichier :** `{0}`', name),
              tr('> **Contenu :** {0} rôles · {1} catégories · {2} salons · {3} emojis', c.roles, c.categories, c.channels, c.emojis),
              '',
              old ? tr('-# Remplace l\'ancien fichier du même nom') : '',
              tr('-# {0}load sur un autre serveur pour le charger', msg.prefix),
            ].filter((l, k) => l || k === 2).join('\n'),
            tr('Serveur enregistré')
          ),
        ],
      });
    },
  },

  load: {
    perm: null,
    async run(msg) {
      const gid = msg.guild.id;
      if (msg.author.id !== msg.guild.ownerId) return say(msg, tr('Réservé au propriétaire du serveur'));

      const copies = listCopies(msg.author.id);
      if (!copies.length) return say(msg, tr('Aucun serveur enregistré\n-# Fais {0}save sur le serveur à copier', msg.prefix), tr('Charger un serveur'));

      const rows = [];
      for (let k = 0; k < copies.length && rows.length < 5; k += 25) {
        rows.push(
          new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId(`load_pick:${rows.length}`)
              .setPlaceholder(tr('Choisis un serveur à charger...'))
              .addOptions(
                copies.slice(k, k + 25).map(({ name, copy }) =>
                  new StringSelectMenuOptionBuilder()
                    .setLabel(copy.meta.name.slice(0, 100))
                    .setValue(name)
                    .setDescription(
                      `${name} · ${tr('{0} rôles · {1} salons', copy.meta.counts.roles, copy.meta.counts.channels)} · ${new Date(copy.meta.createdAt).toLocaleDateString(LOCALE)}`.slice(0, 100)
                    )
                )
              )
          )
        );
      }

      const sent = await msg.reply(box({
        embeds: [
          mk(
            gid,
            [
              tr('Choisis le serveur à copier sur **ce serveur**.'),
              '',
              tr('**Tous les salons et rôles actuels seront supprimés** puis remplacés.'),
              tr('Les messages et les membres ne sont pas copiés.'),
            ].join('\n'),
            tr('Charger un serveur')
          ),
        ],
        components: rows,
        allowedMentions: { repliedUser: false },
      }));
      pendingLoads.set(sent.id, { userId: msg.author.id, name: null });
      setTimeout(() => {
        if (pendingLoads.delete(sent.id)) {
          sent.edit(boxEdit({ embeds: [mk(gid, tr('Demande expirée'), tr('Charger un serveur'))] })).catch(() => {});
        }
      }, 2 * 60 * 1000);
    },
  },

  copymessage: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const p = msg.prefix;
      const usage = [
        tr('`{0}copymessage <id ou lien du message> #salon`', p),
        tr('-# Le #salon est l\'endroit où la copie sera envoyée.'),
        tr('-# Avec un ID, le message est cherché dans tout le serveur.'),
      ].join('\n');

      const last = args[args.length - 1] || '';
      const targetId = /^<#(\d+)>$/.exec(last)?.[1] || (args.length > 1 ? /^(\d{15,21})$/.exec(last)?.[1] : null);
      const target = targetId && msg.guild.channels.cache.get(targetId);
      if (!args[0] || !targetId) return say(msg, usage, tr('Copier un message'));
      if (!target?.isTextBased()) return say(msg, tr('Salon de destination introuvable'));

      const link = /channels\/(\d+|@me)\/(\d+)\/(\d+)/.exec(args[0]);
      const pair = /^(\d{15,21})-(\d{15,21})$/.exec(args[0]);
      let original = null;
      let sourceChannel = null;

      if (link || pair) {
        const [chId, msgId] = link ? [link[2], link[3]] : [pair[1], pair[2]];
        sourceChannel = await client.channels.fetch(chId).catch(() => null);
        if (!sourceChannel?.isTextBased()) return say(msg, tr('Salon du message introuvable (le bot n\'y a pas accès ?)'));
        original = await sourceChannel.messages.fetch(msgId).catch(() => null);
      } else if (/^\d{15,21}$/.test(args[0])) {
        const searching = await say(msg, tr('Recherche du message...'));
        const channels = [
          msg.channel,
          ...msg.guild.channels.cache.filter((c) => c.isTextBased() && c.id !== msg.channel.id).values(),
          ...msg.guild.channels.cache.filter((c) => c.threads).flatMap((c) => c.threads.cache).values(),
        ];
        for (const ch of channels) {
          if (!ch.viewable) continue;
          original = await ch.messages?.fetch(args[0]).catch(() => null);
          if (original) {
            sourceChannel = ch;
            break;
          }
        }
        await searching.delete().catch(() => {});
      } else {
        return say(msg, usage, tr('Copier un message'));
      }

      if (!original) {
        return say(msg, tr('Message introuvable\n-# Vérifie l\'ID, ou utilise le lien du message (clic droit → Copier le lien du message)'));
      }

      if (sourceChannel.guildId !== gid && !botOwners.has(msg.author.id)) {
        const there = await sourceChannel.guild?.members.fetch(msg.author.id).catch(() => null);
        if (!there?.permissions.has(PermissionFlagsBits.Administrator)) return say(msg, tr('Tu dois être admin sur le serveur du message'));
      }

      const files = original.attachments.map((a) => ({ attachment: a.url, name: a.name, description: a.description ?? undefined }));
      const payload = {
        content: original.content || undefined,
        embeds: original.embeds.map((e) => e.toJSON()).slice(0, 10),
        files,
        allowedMentions: { parse: [] },
      };
      const stickers = original.stickers.filter((s) => s.guildId === target.guildId).map((s) => s.id);
      if (stickers.length) payload.stickers = stickers;

      let sent = await target.send(payload).catch(() => null);
      if (!sent && files.length) {
        const links = original.attachments.map((a) => a.url).join('\n');
        sent = await target
          .send({ ...payload, files: [], content: cut(`${original.content || ''}\n${links}`.trim(), 2000) })
          .catch(() => null);
      }
      if (!sent) return say(msg, tr('Impossible d\'envoyer le message (vide ou trop long ?)'));

      let missed = 0;
      for (const r of original.reactions.cache.values()) {
        const emoji = r.emoji.id ? `${r.emoji.animated ? 'a' : ''}:${r.emoji.name}:${r.emoji.id}` : r.emoji.name;
        const ok = await sent.react(emoji).then(() => true, () => false);
        if (!ok) missed++;
      }

      if (target.id === msg.channel.id && !missed) return msg.delete().catch(() => {});
      return say(
        msg,
        [tr('Message copié dans {0} · [voir]({1})', target, sent.url), missed ? tr('-# {0} réaction(s) non copiée(s) (emoji inaccessible)', missed) : '']
          .filter(Boolean)
          .join('\n')
      );
    },
  },

  dmall: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      if (msg.author.id !== msg.guild.ownerId) return say(msg, tr('Réservé au propriétaire du serveur'));

      if ((args[0] || '').toLowerCase() === 'stop') {
        const job = dmJobs.get(gid);
        if (!job) return say(msg, tr('Aucun envoi en cours'));
        job.stop = true;
        return say(msg, tr('Envoi arrêté'));
      }
      if (dmJobs.has(gid)) return say(msg, tr('Un envoi est déjà en cours · `{0}dmall stop`', msg.prefix));

      const text = msg.rest;
      if (!text) return say(msg, tr('Usage : {0}dmall ton message', msg.prefix));
      if (text.replace(/\{user\}/gi, '<@000000000000000000000>').length > 2000) return say(msg, tr('Message trop long (2000 caractères max)'));

      const members = await fetchAllMembers(msg.guild);
      if (!members) return say(msg, tr('Impossible de récupérer les membres'));
      const targets = [...members.filter((m) => !m.user.bot && m.id !== msg.author.id).values()];
      const minutes = Math.ceil((targets.length * DM_DELAY) / 60000);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('dmall_confirm').setLabel(tr('Envoyer')).setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('dmall_cancel').setLabel(tr('Annuler')).setStyle(ButtonStyle.Secondary)
      );
      const confirm = await msg.reply(box({
        embeds: [
          mk(
            gid,
            [
              tr('Envoyer ce message en MP à **{0} membres** ?', targets.length),
              tr('Durée estimée : **~{0} min**', minutes),
              '',
              tr('**Aperçu :**'),
              cut(text, 1500),
              '',
              tr('-# Les MP en masse peuvent faire signaler ou bloquer le bot par Discord.'),
            ].join('\n'),
            tr('DM à tout le monde')
          ),
        ],
        components: [row],
        allowedMentions: { repliedUser: false },
      }));
      pendingDms.set(confirm.id, { userId: msg.author.id, text, targets });
      setTimeout(() => {
        if (pendingDms.delete(confirm.id)) confirm.edit(boxEdit({ embeds: [mk(gid, tr('Demande expirée'), tr('DM à tout le monde'))] })).catch(() => {});
      }, 60 * 1000);
    },
  },

  invitebot: {
    perm: null,
    async run(msg) {
      const url = CONFIG.lienInvitation || `https://discord.com/oauth2/authorize?client_id=${client.application.id}&permissions=8&integration_type=0&scope=bot`;
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel(tr('Inviter le bot')).setStyle(ButtonStyle.Link).setURL(url)
      );
      return msg.reply(box({
        embeds: [mk(msg.guild.id, tr('[Clique ici pour inviter le bot]({0}){1}', url, Array.isArray(serverWl) ? tr('\n-# Pense à autoriser le serveur avec {0}swl add <id>', msg.prefix) : ''), tr('Inviter le bot'))],
        components: [row],
        allowedMentions: { repliedUser: false },
      }));
    },
  },

  swl: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const p = msg.prefix;
      if (!botOwners.has(msg.author.id)) return say(msg, tr('Réservé au propriétaire du bot'));
      const sub = (args[0] || '').toLowerCase();
      const id = /^(\d{15,21})$/.exec(args[1] || '')?.[1];

      if (sub === 'on') {
        if (!Array.isArray(serverWl)) serverWl = [...client.guilds.cache.keys()];
        saveServerWl();
        return say(msg, tr('Whitelist activée avec {0} serveurs : le bot quittera les autres', serverWl.length));
      }
      if (sub === 'off') {
        serverWl = null;
        saveServerWl();
        return say(msg, tr('Whitelist désactivée : le bot reste sur tous les serveurs'));
      }
      if (!Array.isArray(serverWl)) return say(msg, tr("Whitelist désactivée\n-# {0}swl on pour l'activer", p));

      if (sub === 'add') {
        if (!id) return say(msg, tr('Usage : {0}swl add <id du serveur>', p));
        if (!serverWl.includes(id)) serverWl.push(id);
        saveServerWl();
        return say(msg, tr('Serveur `{0}` autorisé', id));
      }
      if (sub === 'remove') {
        if (!id) return say(msg, tr('Usage : {0}swl remove <id du serveur>', p));
        serverWl = serverWl.filter((x) => x !== id);
        saveServerWl();
        const g = client.guilds.cache.get(id);
        if (g) await g.leave().catch(() => {});
        return say(msg, tr('Serveur `{0}` retiré{1}', id, g ? tr(' et quitté') : ''));
      }

      const lines = serverWl.map((x) => {
        const g = client.guilds.cache.get(x);
        return `\`${x}\` · ${g ? g.name : tr('*bot absent*')}`;
      });
      return say(
        msg,
        [...lines, '', `-# ${p}swl add <id> · ${p}swl remove <id> · ${p}swl off`].join('\n'),
        tr('Serveurs autorisés ({0})', serverWl.length)
      );
    },
  },

  invrole: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const p = msg.prefix;
      const sub = (args[0] || '').toLowerCase();
      const roleArg = (a) => /^<@&(\d+)>$/.exec(a || '')?.[1] || /^(\d{15,21})$/.exec(a || '')?.[1];

      if (sub === 'on' || sub === 'off') {
        setCfg(gid, 'invite_roles', sub === 'on');
        if (sub === 'on') syncInviteRewards(msg.guild);
        return say(msg, tr("Rôles d'invitations {0}", sub === 'on' ? tr('activés') : tr('désactivés')));
      }

      if (sub === 'add') {
        const n = Number(args[1]);
        const id = roleArg(args[2]);
        if (!Number.isInteger(n) || n < 1 || !id) return say(msg, tr('Usage : {0}invrole add 5 @role', p));
        const role = msg.guild.roles.cache.get(id);
        if (!role) return say(msg, tr('Rôle introuvable'));
        if (role.managed || role.permissions.has(PermissionFlagsBits.Administrator)) return say(msg, tr('{0} ne peut pas être donné', role));
        if (!role.editable) return say(msg, tr('{0} est au-dessus du rôle du bot', role));
        const list = inviteRewards(gid).filter((r) => r.role !== id);
        list.push({ n, role: id });
        setCfg(gid, 'invite_rewards', list.sort((a, b) => a.n - b.n));
        syncInviteRewards(msg.guild);
        return say(msg, tr('{0} à **{1} invitations**', role, n));
      }

      if (sub === 'remove' || sub === 'del') {
        const id = roleArg(args[1]);
        const list = inviteRewards(gid);
        if (!id || !list.some((r) => r.role === id)) return say(msg, tr('Usage : {0}invrole remove @role', p));
        setCfg(gid, 'invite_rewards', list.filter((r) => r.role !== id));
        return say(msg, tr('Palier <@&{0}> supprimé', id));
      }

      if (sub === 'sync') {
        await say(msg, tr('Vérification en cours'));
        await syncInviteRewards(msg.guild);
        return msg.channel.send({ embeds: [mk(gid, tr('Vérification terminée'))] });
      }

      const list = inviteRewards(gid);
      const embed = mk(
        gid,
        [
          tr('> **Statut :** {0}', cfg(gid, 'invite_roles') ? tr('activé') : tr('désactivé')),
          '',
          list.length ? list.map((r) => tr('<@&{0}> · {1} invitations', r.role, r.n)).join('\n') : tr('Aucun palier'),
          '',
          `-# ${p}invrole add 5 @role · ${p}invrole remove @role · ${p}invrole on/off · ${p}invrole sync`,
        ].join('\n'),
        tr('Rôles d\'invitations')
      );
      return msg.reply({ embeds: [embed], allowedMentions: { parse: [], repliedUser: false } });
    },
  },

  rolemenu: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const ids = [...new Set(args.map((a) => /^<@&(\d+)>$/.exec(a)?.[1] || /^(\d{15,21})$/.exec(a)?.[1]).filter(Boolean))];
      if (!ids.length) return say(msg, tr('Usage : {0}rolemenu @role @role ... (25 max)', msg.prefix));
      if (ids.length > 25) return say(msg, tr('25 rôles maximum'));

      const roles = [];
      for (const id of ids) {
        const role = msg.guild.roles.cache.get(id);
        if (!role) return say(msg, tr('Rôle introuvable : `{0}`', id));
        if (role.managed || role.id === gid) return say(msg, tr('{0} ne peut pas être donné', role));
        if (role.permissions.has(PermissionFlagsBits.Administrator) || role.permissions.has(PermissionFlagsBits.ManageGuild)) {
          return say(msg, tr('{0} a des permissions dangereuses', role));
        }
        if (!role.editable) return say(msg, tr('{0} est au-dessus du rôle du bot', role));
        roles.push(role);
      }

      const emoji = cfg(gid, 'rolemenu_emoji');
      const menu = new StringSelectMenuBuilder()
        .setCustomId('rolemenu')
        .setPlaceholder(String(cfg(gid, 'rolemenu_placeholder')).slice(0, 150))
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(
          roles.map((r) => {
            const o = new StringSelectMenuOptionBuilder().setLabel(r.name.slice(0, 100)).setValue(r.id);
            if (emoji) o.setEmoji(emoji);
            return o;
          })
        );

      const embed = mk(gid, cfg(gid, 'rolemenu_message'), `${emoji ? `${emoji} ` : ''}${cfg(gid, 'rolemenu_titre')}`);
      await msg.channel.send(box({ embeds: [embed], components: [new ActionRowBuilder().addComponents(menu)] }));
      await msg.delete().catch(() => {});
    },
  },

  roleperso: {
    perm: null,
    async run(msg) {
      const gid = msg.guild.id;
      const sid = cfg(gid, 'soutien_role');
      if (!sid || !msg.guild.roles.cache.has(sid)) {
        return say(msg, tr("Configure d'abord le rôle soutien : `{0}set soutien_role @role`", msg.prefix));
      }
      await msg.channel.send(box(rpPanel(msg.guild)));
      await msg.delete().catch(() => {});
    },
  },

  rolepersoclear: {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const users = rolesPerso[gid] || {};
      const ids = Object.keys(users);
      if (!ids.length) return say(msg, tr('Aucun rôle perso sur ce serveur'));
      if (!/^confirm(er|ar)?$/i.test(args[0] || '')) {
        return say(msg, tr('**{0} rôles perso** vont être supprimés.\nConfirme avec `{1}rolepersoclear confirmer`', ids.length, msg.prefix));
      }
      let deleted = 0;
      for (const uid of ids) {
        const role = msg.guild.roles.cache.get(users[uid].roleId);
        if (role) await role.delete(tr('Rôles perso supprimés par {0}', msg.author.tag)).then(() => deleted++, () => {});
        delete users[uid];
      }
      saveRolesPerso();
      sendLog(msg.guild, 'roles', tr('Rôles perso supprimés'), [tr('> **Par :** {0}', msg.author), tr('> **Rôles :** {0}', deleted)], msg.author);
      console.log(tr('Roles perso supprimes: {0}', deleted));
      return say(msg, tr('**{0} rôles perso** supprimés', deleted));
    },
  },
};

function showValue(guild, key) {
  const v = cfg(guild.id, key);
  const t = CONFIG_KEYS[key].type;
  const off = tr('*désactivé*');
  if (v === null || v === undefined || v === '') return off;
  switch (t) {
    case 'role':
      return guild.roles.cache.has(v) ? `<@&${v}>` : tr('`{0}` *(introuvable)*', v);
    case 'channel':
    case 'category':
      return guild.channels.cache.has(v) ? `<#${v}>` : tr('`{0}` *(introuvable)*', v);
    case 'channels':
      return v.length ? v.map((id) => `<#${id}>`).join(' ') : off;
    case 'bool':
      return v ? tr('oui') : tr('non');
    case 'color':
      return `\`#${v}\``;
    default: {
      const s = String(v).replace(/\n/g, ' ⏎ ');
      return `\`${s.length > 70 ? `${s.slice(0, 70)}...` : s}\``;
    }
  }
}

function parseValue(guild, type, raw) {
  const id = (s) => /^<[@#][&!]?(\d+)>$/.exec(s)?.[1] || /^(\d{15,21})$/.exec(s)?.[1];
  if (/^(off|aucun|none|non?|ninguno)$/i.test(raw) && type !== 'bool') {
    return { value: type === 'channels' ? [] : type === 'text' ? '' : null };
  }
  switch (type) {
    case 'role': {
      const r = id(raw);
      if (!r || !guild.roles.cache.has(r)) return { error: tr('Rôle introuvable (mentionne-le ou mets son ID)') };
      return { value: r };
    }
    case 'channel': {
      const c = id(raw);
      if (!c || !guild.channels.cache.get(c)?.isTextBased()) return { error: tr('Salon introuvable') };
      return { value: c };
    }
    case 'category': {
      const c = id(raw);
      if (!c || guild.channels.cache.get(c)?.type !== ChannelType.GuildCategory) return { error: tr('Catégorie introuvable (mets son ID)') };
      return { value: c };
    }
    case 'channels': {
      const list = raw.split(/[\s,]+/).map(id).filter(Boolean);
      if (!list.length || !list.every((c) => guild.channels.cache.has(c))) return { error: tr('Salons introuvables') };
      return { value: [...new Set(list)] };
    }
    case 'bool':
      if (/^(on|oui|yes|s[ií]|true|1)$/i.test(raw)) return { value: true };
      if (/^(off|non?|false|0)$/i.test(raw)) return { value: false };
      return { error: tr('Valeur attendue : on ou off') };
    case 'color': {
      const hex = raw.replace('#', '').toLowerCase();
      if (!/^[0-9a-f]{6}$/.test(hex)) return { error: tr('Couleur attendue : #ffffff') };
      return { value: hex };
    }
    case 'id': {
      const i = id(raw);
      if (!i) return { error: tr('ID invalide') };
      return { value: i };
    }
    case 'number': {
      const n = Number(raw.replace(',', '.'));
      if (!Number.isFinite(n) || n < 0) return { error: tr('Nombre attendu (ex : 7)') };
      return { value: n };
    }
    default:
      return { value: raw.replace(/\\n/g, '\n').slice(0, 1800) };
  }
}

const RP_FILE = path.join(__dirname, 'rolesperso.json');
let rolesPerso = {};
try {
  rolesPerso = JSON.parse(fs.readFileSync(RP_FILE, 'utf8'));
} catch {
  rolesPerso = {};
}
const saveRolesPerso = () => fs.writeFileSync(RP_FILE, JSON.stringify(rolesPerso, null, 2));
const rpGet = (gid, uid) => rolesPerso[gid]?.[uid];
const rpBusy = new Set();

const RP_COLORS = {
  blanc: 'ffffff', noir: '010101', rouge: 'ff0000', bleu: '0066ff', vert: '00cc44', jaune: 'ffdd00',
  orange: 'ff8800', rose: 'ff66cc', violet: '9933ff', cyan: '00e5ff', gris: '99aaa5', marron: '8b4513',
};
function rpColor(raw) {
  const s = String(raw || '').trim().toLowerCase().replace('#', '');
  if (!s) return null;
  if (RP_COLORS[s]) return parseInt(RP_COLORS[s], 16);
  if (/^[0-9a-f]{6}$/.test(s)) return parseInt(s, 16) || 0x010101;
  return undefined;
}
const hex = (n) => (n ? `#${n.toString(16).padStart(6, '0')}` : '');

function rpEmoji(guild, raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const id = /^<a?:\w+:(\d+)>$/.exec(s)?.[1] || /^(\d{15,21})$/.exec(s)?.[1];
  const name = s.replace(/^:|:$/g, '').toLowerCase();
  const e = id ? guild.emojis.cache.get(id) : guild.emojis.cache.find((x) => x.name?.toLowerCase() === name);
  if (e) return { custom: e };
  if (/^\p{Extended_Pictographic}/u.test(s)) return { unicode: s };
  return undefined;
}

function rpPanel(guild) {
  const gid = guild.id;
  const menu = new StringSelectMenuBuilder()
    .setCustomId('rp_menu')
    .setPlaceholder(tr('Gérer mon rôle perso...'))
    .addOptions(
      new StringSelectMenuOptionBuilder().setLabel(tr('Créer / modifier mon rôle')).setDescription(tr('Nom, couleur, dégradé, emoji')).setValue('edit'),
      new StringSelectMenuOptionBuilder().setLabel(tr('Voir mon rôle')).setValue('info'),
      new StringSelectMenuOptionBuilder().setLabel(tr('Supprimer mon rôle')).setValue('delete')
    );
  const text = fill(cfg(gid, 'roleperso_message'), { delai: cfg(gid, 'roleperso_delai') });
  const emoji = cfg(gid, 'soutien_emoji');
  return { embeds: [mk(gid, text, `${emoji ? `${emoji} ` : ''}${cfg(gid, 'roleperso_titre')}`)], components: [new ActionRowBuilder().addComponents(menu)] };
}

const rpReset = (i) => i.message?.edit(boxEdit(rpPanel(i.guild))).catch(() => {});

async function rpSync(member) {
  if (!member || member.user?.bot) return;
  const gid = member.guild.id;
  const entry = rpGet(gid, member.id);
  if (!entry) return;
  const role = member.guild.roles.cache.get(entry.roleId);
  if (!role) {
    delete rolesPerso[gid][member.id];
    return saveRolesPerso();
  }
  const sid = cfg(gid, 'soutien_role');
  if (!sid) return;
  const soutien = member.roles.cache.has(sid);
  const has = member.roles.cache.has(role.id);
  if (soutien) {
    if (entry.lostAt) {
      entry.lostAt = null;
      saveRolesPerso();
    }
    if (!has) await member.roles.add(role, tr('Soutien récupéré')).then(() => console.log(tr('Role perso remis: {0}', member.user.tag)), () => {});
  } else {
    if (!entry.lostAt) {
      entry.lostAt = Date.now();
      saveRolesPerso();
    }
    if (has) await member.roles.remove(role, tr('Plus soutien')).then(() => console.log(tr('Role perso retire: {0}', member.user.tag)), () => {});
  }
}

async function rpExpire() {
  for (const [gid, users] of Object.entries(rolesPerso)) {
    const guild = client.guilds.cache.get(gid);
    if (!guild) continue;
    const delai = Number(cfg(gid, 'roleperso_delai')) * 24 * 3600 * 1000;
    for (const [uid, entry] of Object.entries(users)) {
      const member = guild.members.cache.get(uid) || (await guild.members.fetch(uid).catch(() => null));
      if (member) await rpSync(member);
      else if (!entry.lostAt) {
        entry.lostAt = Date.now();
        saveRolesPerso();
      }
      if (!users[uid] || !entry.lostAt || Date.now() - entry.lostAt < delai) continue;
      const role = guild.roles.cache.get(entry.roleId);
      if (role) await role.delete(tr('Rôle perso expiré')).catch(() => {});
      delete users[uid];
      saveRolesPerso();
      console.log(tr('Role perso supprime: {0}', uid));
      sendLog(guild, 'roles', tr('Rôle perso expiré'), [tr('> **Membre :** <@{0}>', uid), tr('> **Rôle :** {0}', role?.name || entry.roleId)]);
    }
  }
}

client.once('clientReady', () => {
  setTimeout(rpExpire, 60 * 1000);
  setInterval(rpExpire, 60 * 60 * 1000);
});

client.on('guildMemberUpdate', (oldM, member) => {
  const sid = cfg(member.guild.id, 'soutien_role');
  if (!sid || !rpGet(member.guild.id, member.id)) return;
  if (oldM.partial || oldM.roles.cache.has(sid) !== member.roles.cache.has(sid)) rpSync(member);
});

client.on('guildMemberAdd', (member) => {
  if (rpGet(member.guild.id, member.id)) setTimeout(() => rpSync(member), 5000);
});

client.on('guildMemberRemove', (member) => {
  const entry = rpGet(member.guild.id, member.id);
  if (entry && !entry.lostAt) {
    entry.lostAt = Date.now();
    saveRolesPerso();
  }
});

client.on('roleDelete', (role) => {
  const users = rolesPerso[role.guild.id];
  if (!users) return;
  for (const [uid, e] of Object.entries(users)) if (e.roleId === role.id) delete users[uid];
  saveRolesPerso();
});

const rpEnhanced = (guild) => guild.features.includes('ENHANCED_ROLE_COLORS');
const rpIcons = (guild) => guild.features.includes('ROLE_ICONS');
const rpPrimary = (role) => role?.colors?.primaryColor ?? role?.color ?? 0;
const rpSkip = (s) => /^(passer|garder|keep|mantener|skip|pareil|ok)$/i.test(s.trim());

const rpSessions = new Map();
const RP_TIMEOUT = 5 * 60 * 1000;

function rpEmojiList(guild) {
  return [...guild.emojis.cache.values()].filter((e) => e.available !== false).sort((a, b) => a.name.localeCompare(b.name));
}

async function rpClose(channel, delay = 0) {
  const s = rpSessions.get(channel.id);
  if (s) clearTimeout(s.timer);
  rpSessions.delete(channel.id);
  setTimeout(() => channel.delete(tr('Rôle perso terminé')).catch(() => {}), delay);
}

function rpTouch(channel) {
  const s = rpSessions.get(channel.id);
  if (!s) return;
  clearTimeout(s.timer);
  s.timer = setTimeout(async () => {
    await channel.send({ embeds: [mk(channel.guild.id, tr('Temps écoulé, salon fermé'))] }).catch(() => {});
    rpClose(channel, 5000);
  }, RP_TIMEOUT);
}

async function rpOpen(i) {
  const guild = i.guild;
  const gid = guild.id;
  const existing = [...rpSessions.entries()].find(([, s]) => s.guildId === gid && s.userId === i.user.id);
  if (existing && guild.channels.cache.has(existing[0])) return tr('Ton salon est déjà ouvert : <#{0}>', existing[0]);

  const me = guild.members.me;
  const parent = guild.channels.cache.get(cfg(gid, 'roleperso_categorie'))?.id || i.channel?.parentId || null;
  const channel = await guild.channels.create({
    name: `role-${i.user.username}`.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 90) || tr('role-perso'),
    type: ChannelType.GuildText,
    parent,
    topic: `roleperso:${i.user.id}`,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.UseExternalEmojis] },
      { id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] },
    ],
    reason: tr('Rôle perso de {0}', i.user.tag),
  });
  rpSessions.set(channel.id, { guildId: gid, userId: i.user.id, step: 'name', data: {} });
  rpTouch(channel);

  const entry = rpGet(gid, i.user.id);
  const role = entry && guild.roles.cache.get(entry.roleId);
  await channel.send({
    content: `${i.user}`,
    embeds: [
      mk(
        gid,
        [
          role ? tr('Tu modifies ton rôle {0}', role) : tr('On crée ton rôle perso en 3 étapes'),
          '',
          tr('**Étape 1/3 · Nom**'),
          tr('Écris le nom de ton rôle{0}', role ? tr(' (ou `garder`)') : ''),
          '',
          tr('-# `annuler` à tout moment · salon fermé après 5 min sans réponse'),
        ].join('\n'),
        `${cfg(gid, 'soutien_emoji') ? `${cfg(gid, 'soutien_emoji')} ` : ''}${role ? tr('Modifier mon rôle') : tr('Créer mon rôle')}`
      ),
    ],
  });
  return tr('Ton salon est ouvert : {0}', channel);
}

async function rpAskColor(channel, s) {
  const gid = channel.guild.id;
  const enhanced = rpEnhanced(channel.guild);
  const lines = [
    tr('**Étape 2/3 · Couleur**'),
    tr('Choisis ta couleur ici et copie son code :'),
    'https://htmlcolorcodes.com/fr/',
    '',
    tr('Puis écris le code : `#ff66cc`'),
    enhanced ? tr('Deux codes pour un dégradé : `#ff0000 #0000ff`\n`holo` pour l\'effet holographique') : null,
    tr('`aucune` pour pas de couleur{0}', s.hasRole ? tr(' · `garder` pour ne rien changer') : ''),
  ].filter((l) => l !== null);
  await channel.send({ embeds: [mk(gid, lines.join('\n'))] });
}

async function rpAskEmoji(channel, s) {
  const guild = channel.guild;
  const gid = guild.id;
  const list = rpEmojiList(guild);
  if (!rpIcons(guild) || !list.length) return false;
  const cells = list.map((e, k) => `\`${k + 1}\` ${e}`);
  const embeds = [];
  let text = '';
  cells.forEach((c, k) => {
    const add = (k % 5 === 0 ? (text ? '\n' : '') : '   ') + c;
    if (text.length + add.length > 3600) {
      embeds.push(mk(gid, text));
      text = c;
    } else text += add;
  });
  if (text) embeds.push(mk(gid, text));
  embeds[0].setTitle(tr('Emojis du serveur · {0}', list.length));
  for (const e of embeds) await channel.send({ embeds: [e] });
  await channel.send({
    embeds: [
      mk(
        gid,
        [
          tr('**Étape 3/3 · Emoji**'),
          tr('Écris le **numéro** de l\'emoji, ou colle-le directement.'),
          tr("`aucun` pour pas d'emoji{0}", s.hasRole ? tr(' · `garder` pour ne rien changer') : ''),
        ].join('\n')
      ),
    ],
  });
  return true;
}

function rpAnchorRole(guild) {
  return guild.roles.cache.get(cfg(guild.id, 'roleperso_ancre')) || guild.roles.cache.get(cfg(guild.id, 'soutien_role')) || null;
}
function rpPosition(guild) {
  const top = guild.members.me.roles.highest.position;
  const anchor = rpAnchorRole(guild);
  return Math.max(1, Math.min(anchor ? anchor.position + 1 : 1, top));
}
async function rpPlace(guild) {
  const users = rolesPerso[guild.id];
  const anchor = rpAnchorRole(guild);
  if (!users || !anchor) return;
  const roles = Object.values(users).map((e) => guild.roles.cache.get(e.roleId)).filter((r) => r && r.editable);
  let moved = 0;
  for (const r of roles) {
    const a = rpAnchorRole(guild);
    if (r.position > a.position && r.position <= a.position + roles.length) continue;
    await r.setPosition(rpPosition(guild), { reason: tr('Rôle perso remis à sa place') }).then(() => moved++, () => {});
  }
  if (moved) console.log(tr('Roles perso replaces: {0}', moved));
}

async function rpFinish(channel, s) {
  const guild = channel.guild;
  const gid = guild.id;
  const member = await guild.members.fetch(s.userId).catch(() => null);
  const sid = cfg(gid, 'soutien_role');
  if (!member || !sid || !member.roles.cache.has(sid)) {
    await channel.send({ embeds: [mk(gid, tr('Réservé aux soutiens'))] }).catch(() => {});
    return rpClose(channel, 5000);
  }
  const key = `${gid}:${s.userId}`;
  if (rpBusy.has(key)) return channel.send({ embeds: [mk(gid, tr('Patiente, ton rôle est déjà en cours de création'))] }).catch(() => {});
  rpBusy.add(key);
  const cur = rpGet(gid, s.userId);
  const existed = cur && guild.roles.cache.get(cur.roleId);
  const { name, colors, emoji } = s.data;
  const edit = {};
  if (name) edit.name = name;
  if (colors) edit.colors = colors;
  if (emoji !== undefined && rpIcons(guild)) Object.assign(edit, emoji ? emoji.opts : { icon: null, unicodeEmoji: null });
  try {
    let r = existed;
    if (r) {
      if (!r.editable) throw new Error(tr('ton rôle est au-dessus du rôle du bot'));
      r = await r.edit({ ...edit, reason: tr('Rôle perso de {0}', member.user.tag) });
    } else {
      if (guild.roles.cache.size >= 245) throw new Error(tr('le serveur a trop de rôles'));
      const me = guild.members.me;
      const position = rpPosition(guild);
      r = await guild.roles.create({
        name: edit.name || member.displayName,
        ...edit,
        permissions: [],
        mentionable: false,
        hoist: false,
        position,
        reason: tr('Rôle perso de {0}', member.user.tag),
      });
      rolesPerso[gid] ??= {};
      rolesPerso[gid][s.userId] = { roleId: r.id, lostAt: null };
    }
    if (emoji !== undefined) rolesPerso[gid][s.userId].emoji = emoji ? emoji.text : null;
    saveRolesPerso();
    await member.roles.add(r, tr('Rôle perso')).catch(() => {});
    sendLog(guild, 'roles', existed ? tr('Rôle perso modifié') : tr('Rôle perso créé'), [tr('> **Membre :** {0}', member.user), tr('> **Rôle :** {0}', r)], member.user);
    console.log(tr('Role perso {0}: {1}', existed ? tr('modifie') : tr('cree'), member.user.tag));

    const e = rolesPerso[gid][s.userId].emoji;
    const c1 = rpPrimary(r);
    const c2 = r.colors?.secondaryColor;
    const done = mk(gid)
      .setColor(c1 || color(gid))
      .setTitle(existed ? tr('Rôle modifié') : tr('Rôle créé'))
      .setDescription(quote(
        [tr('> **Rôle :** {0}', r), tr('> **Couleur :** {0}{1}', c1 ? `\`${hex(c1)}\`` : tr('aucune'), c2 ? ` → \`${hex(c2)}\`` : ''), e ? tr('> **Emoji :** {0}', e) : null, '', tr('-# Salon fermé dans 15 secondes')]
          .filter((l) => l !== null)
          .join('\n')
      ));
    const thumb = r.iconURL?.({ size: 128 });
    if (thumb) done.setThumbnail(thumb);
    await channel.send({ embeds: [done] }).catch(() => {});
  } catch (err) {
    console.error(tr('Erreur role perso: {0}', err.message));
    await channel.send({ embeds: [mk(gid, tr('Impossible : {0}', err.message))] }).catch(() => {});
  } finally {
    rpBusy.delete(key);
  }
  rpClose(channel, 15000);
}

client.on('messageCreate', async (msg) => {
  const s = rpSessions.get(msg.channelId);
  if (!s || msg.author.id !== s.userId) return;
  const guild = msg.guild;
  const gid = guild.id;
  const text = msg.content.trim();
  const retry = (t) => msg.reply({ embeds: [mk(gid, t)], allowedMentions: { repliedUser: false } }).catch(() => {});
  if (/^(annuler|cancel|cancelar)$/i.test(text)) {
    await msg.channel.send({ embeds: [mk(gid, tr('Annulé, salon fermé'))] }).catch(() => {});
    return rpClose(msg.channel, 3000);
  }
  if (s.busy) return;
  rpTouch(msg.channel);
  const entry = rpGet(gid, s.userId);
  s.hasRole = Boolean(entry && guild.roles.cache.get(entry.roleId));

  if (s.step === 'name') {
    if (rpSkip(text) && s.hasRole) s.data.name = null;
    else {
      const name = text.slice(0, 100);
      if (!name || /@everyone|@here/i.test(name)) return retry(tr('Nom invalide, réessaie'));
      s.data.name = name;
    }
    s.step = 'color';
    return rpAskColor(msg.channel, s);
  }

  if (s.step === 'color') {
    const enhanced = rpEnhanced(guild);
    const parts = text.split(/[\s,]+/).filter(Boolean);
    const needBoost = tr('Les dégradés ne sont pas disponibles sur ce serveur, choisis une couleur unie');
    if (rpSkip(text)) s.data.colors = null;
    else if (/^(aucune?|none|ninguno|ninguna)$/i.test(text)) s.data.colors = { primaryColor: 0, ...(enhanced ? { secondaryColor: null, tertiaryColor: null } : {}) };
    else if (/^holo/i.test(text)) {
      if (!enhanced) return retry(needBoost);
      const { HolographicStyle } = require('discord.js').Constants;
      s.data.colors = { primaryColor: HolographicStyle.Primary, secondaryColor: HolographicStyle.Secondary, tertiaryColor: HolographicStyle.Tertiary };
    } else {
      const c1 = rpColor(parts[0]);
      const c2 = parts[1] ? rpColor(parts[1]) : null;
      if (!c1 || c2 === undefined) return retry(tr('Couleur invalide : copie un code du site, comme `#ff66cc`'));
      if (c2 && !enhanced) return retry(needBoost);
      s.data.colors = { primaryColor: c1, ...(enhanced ? { secondaryColor: c2 || null, tertiaryColor: null } : {}) };
    }
    s.step = 'emoji';
    s.busy = true;
    const asked = await rpAskEmoji(msg.channel, s).catch(() => false);
    s.busy = false;
    if (asked) return;
    s.busy = true;
    return rpFinish(msg.channel, s);
  }

  if (s.step === 'emoji') {
    const list = rpEmojiList(guild);
    if (rpSkip(text)) s.data.emoji = undefined;
    else if (/^(aucun|none|ninguno|ninguna)$/i.test(text)) s.data.emoji = null;
    else {
      let e = /^\d+$/.test(text) && text.length < 6 ? list[Number(text) - 1] : null;
      let found = e ? { custom: e } : rpEmoji(guild, text);
      if (!found) return retry(tr('Emoji introuvable : écris son numéro ou colle-le'));
      s.data.emoji = found.custom
        ? { text: found.custom.toString(), opts: { icon: found.custom.imageURL({ extension: 'png', size: 128 }), unicodeEmoji: null } }
        : { text: found.unicode, opts: { icon: null, unicodeEmoji: found.unicode } };
    }
    s.step = 'done';
    s.busy = true;
    return rpFinish(msg.channel, s);
  }
});

client.once('clientReady', () => {
  for (const guild of client.guilds.cache.values()) {
    rpPlace(guild).catch(() => {});
    for (const ch of guild.channels.cache.values()) {
      if (ch.type === ChannelType.GuildText && ch.topic?.startsWith('roleperso:') && !rpSessions.has(ch.id)) {
        ch.delete(tr('Salon de rôle perso abandonné')).catch(() => {});
      }
    }
  }
});

client.on('interactionCreate', async (i) => {
  if (!i.guild || !i.isStringSelectMenu() || i.customId !== 'rp_menu') return;
  const guild = i.guild;
  const gid = guild.id;
  const sid = cfg(gid, 'soutien_role');
  const entry = rpGet(gid, i.user.id);
  const role = entry && guild.roles.cache.get(entry.roleId);
  const choice = i.values[0];
  rpReset(i);

  if (choice === 'edit') {
    if (!sid || !i.member.roles.cache.has(sid)) {
      return i.reply(eph(gid, sid ? tr('Réservé aux soutiens <@&{0}>', sid) : tr('Réservé aux soutiens'))).catch(() => {});
    }
    await i.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    const res = await rpOpen(i).catch((e) => tr("Impossible d'ouvrir le salon : {0}", e.message));
    return i.editReply({ embeds: [mk(gid, res)] }).catch(() => {});
  }
  if (choice === 'info') {
    if (!role) return i.reply(eph(gid, tr('Tu n\'as pas de rôle perso'))).catch(() => {});
    const c2 = role.colors?.secondaryColor;
    const lines = [tr('> **Rôle :** {0}', role), tr('> **Couleur :** {0}{1}', hex(rpPrimary(role)) || tr('aucune'), c2 ? ` → ${hex(c2)}` : '')];
    if (entry.emoji) lines.push(tr('> **Emoji :** {0}', entry.emoji));
    if (entry.lostAt) {
      const end = Math.floor((entry.lostAt + Number(cfg(gid, 'roleperso_delai')) * 86400000) / 1000);
      lines.push(tr('> **Suppression :** <t:{0}:R> si tu ne redeviens pas soutien', end));
    }
    return i.reply(eph(gid, lines.join('\n'))).catch(() => {});
  }
  if (choice === 'delete') {
    if (!role) return i.reply(eph(gid, tr('Tu n\'as pas de rôle perso'))).catch(() => {});
    await role.delete(tr('Rôle perso supprimé par {0}', i.user.tag)).catch(() => {});
    delete rolesPerso[gid][i.user.id];
    saveRolesPerso();
    return i.reply(eph(gid, tr('Rôle perso supprimé'))).catch(() => {});
  }
});

const TV_FILE = path.join(__dirname, 'tempvoc.json');
let tempVoc = {};
try {
  tempVoc = JSON.parse(fs.readFileSync(TV_FILE, 'utf8'));
} catch {
  tempVoc = {};
}
const saveTempVoc = () => fs.writeFile(TV_FILE, JSON.stringify(tempVoc, null, 2), () => {});
const tvData = (gid) => (tempVoc[gid] ??= { hubs: [], rooms: {} });
const tvCreating = new Set();
const tvRenames = new Map();

function tvPanel(guild, room) {
  const embed = mk(
    guild.id,
    [
      tr('> **Propriétaire :** <@{0}>', room.owner),
      tr('> **Mode :** {0}', room.private ? tr('Privé') : tr('Public')),
      '',
      tr('-# Seul le propriétaire peut utiliser ces boutons'),
    ].join('\n'),
    tr('Ton salon vocal')
  );
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tv_rename').setLabel(tr('Renommer')).setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('tv_lock').setLabel(room.private ? tr('Rendre public') : tr('Rendre privé')).setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('tv_kick').setLabel(tr('Déconnecter')).setStyle(ButtonStyle.Secondary)
  );
  return { embeds: [embed], components: [row], allowedMentions: { parse: [] } };
}

async function tvDelete(guild, channelId, reason) {
  const d = tempVoc[guild.id];
  if (!d?.rooms[channelId]) return;
  delete d.rooms[channelId];
  tvRenames.delete(channelId);
  saveTempVoc();
  await guild.channels.cache.get(channelId)?.delete(reason).catch(() => {});
}

async function tvCreate(member, hub) {
  const guild = member.guild;
  const d = tvData(guild.id);
  const key = `${guild.id}:${member.id}`;
  if (tvCreating.has(key)) return;

  const own = Object.keys(d.rooms).find((id) => d.rooms[id].owner === member.id && guild.channels.cache.has(id));
  if (own) return member.voice.setChannel(own).catch(() => {});

  tvCreating.add(key);
  try {
    const ch = await guild.channels.create({
      name: `Salon de ${member.displayName}`.slice(0, 100),
      type: ChannelType.GuildVoice,
      parent: hub.parentId,
      reason: tr('Vocal temporaire de {0}', member.user.tag),
    });
    await ch.permissionOverwrites.edit(member.id, { ViewChannel: true, Connect: true }).catch(() => {});
    d.rooms[ch.id] = { owner: member.id, private: false };
    saveTempVoc();

    const moved = await member.voice.setChannel(ch).then(() => true, () => false);
    if (!moved) return tvDelete(guild, ch.id, tr('Vocal temporaire inutilisé'));
    await ch.send(box(tvPanel(guild, d.rooms[ch.id]))).catch(() => {});
    console.log(tr('Vocal temporaire cree: {0}', member.user.username));
  } catch (e) {
    console.error(tr('Erreur vocal temporaire: {0}', e.message));
  } finally {
    tvCreating.delete(key);
  }
}

client.on('voiceStateUpdate', async (oldS, newS) => {
  const guild = newS.guild;
  const d = tempVoc[guild.id];
  if (!d || oldS.channelId === newS.channelId) return;

  if (oldS.channelId && d.rooms[oldS.channelId]) {
    const ch = guild.channels.cache.get(oldS.channelId);
    if (!ch || ch.members.size === 0) await tvDelete(guild, oldS.channelId, tr('Vocal temporaire vide'));
  }
  if (newS.channelId && d.hubs.includes(newS.channelId) && newS.member && !newS.member.user.bot) {
    await tvCreate(newS.member, newS.channel);
  }
});

client.on('channelDelete', (ch) => {
  const d = ch.guild && tempVoc[ch.guild.id];
  if (!d) return;
  if (d.hubs.includes(ch.id)) d.hubs = d.hubs.filter((id) => id !== ch.id);
  else if (d.rooms[ch.id]) delete d.rooms[ch.id];
  else return;
  saveTempVoc();
});

client.once('clientReady', async () => {
  for (const [gid, d] of Object.entries(tempVoc)) {
    const guild = client.guilds.cache.get(gid);
    if (!guild) continue;
    d.hubs = d.hubs.filter((id) => guild.channels.cache.has(id));
    for (const id of Object.keys(d.rooms)) {
      const ch = guild.channels.cache.get(id);
      if (!ch) delete d.rooms[id];
      else if (ch.members.size === 0) await tvDelete(guild, id, tr('Vocal temporaire vide'));
    }
    saveTempVoc();
  }
});

client.on('interactionCreate', async (i) => {
  if (!i.guild || !i.customId?.startsWith('tv_')) return;
  const guild = i.guild;
  const d = tempVoc[guild.id];
  const ch = guild.channels.cache.get(i.channelId);
  const room = d?.rooms[i.channelId];
  if (!room || !ch) return i.reply(eph(guild.id, tr('Ce salon n\'est plus un vocal temporaire'))).catch(() => {});
  if (i.user.id !== room.owner) return i.reply(eph(guild.id, tr('Seul <@{0}> peut gérer ce salon', room.owner))).catch(() => {});

  if (i.isButton() && i.customId === 'tv_rename') {
    const input = new TextInputBuilder()
      .setCustomId('name')
      .setLabel(tr('Nom du salon'))
      .setStyle(TextInputStyle.Short)
      .setMaxLength(100)
      .setRequired(true)
      .setValue(ch.name.slice(0, 100));
    const modal = new ModalBuilder().setCustomId('tv_renamem').setTitle(tr('Renommer le salon')).addComponents(new ActionRowBuilder().addComponents(input));
    return i.showModal(modal).catch(() => {});
  }
  if (i.isModalSubmit() && i.customId === 'tv_renamem') {
    const name = i.fields.getTextInputValue('name').trim().slice(0, 100);
    if (!name) return i.reply(eph(guild.id, tr('Nom invalide'))).catch(() => {});
    const now = Date.now();
    const recent = (tvRenames.get(ch.id) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (recent.length >= 2) {
      const wait = Math.ceil((recent[0] + 10 * 60 * 1000 - now) / 60000);
      return i.reply(eph(guild.id, tr('Discord limite à 2 renommages par 10 min. Réessaie dans {0} min', wait))).catch(() => {});
    }
    recent.push(now);
    tvRenames.set(ch.id, recent);
    await i.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    const ok = await ch.setName(name, tr('Renommé par {0}', i.user.tag)).then(() => true, () => false);
    return i.editReply({ embeds: [mk(guild.id, ok ? tr('Salon renommé · **{0}**', name) : tr('Impossible de renommer le salon'))] }).catch(() => {});
  }

  if (i.isButton() && i.customId === 'tv_lock') {
    await i.deferUpdate().catch(() => {});
    try {
      if (!room.private) {
        const ow = ch.permissionOverwrites;
        await ow.edit(guild.roles.everyone, { Connect: false });
        for (const o of [...ow.cache.values()]) {
          if (o.type === 0 && o.id !== guild.id) await ow.edit(o.id, { Connect: false });
        }
        for (const m of ch.members.values()) await ow.edit(m.id, { ViewChannel: true, Connect: true });
        await ow.edit(room.owner, { ViewChannel: true, Connect: true });
        room.private = true;
      } else {
        await ch.lockPermissions();
        await ch.permissionOverwrites.edit(room.owner, { ViewChannel: true, Connect: true });
        room.private = false;
      }
      saveTempVoc();
      return i.editReply(boxEdit(tvPanel(guild, room))).catch(() => {});
    } catch (e) {
      return i.followUp(eph(guild.id, tr('Impossible : {0}', e.message))).catch(() => {});
    }
  }

  if (i.isButton() && i.customId === 'tv_kick') {
    const others = ch.members.filter((m) => m.id !== room.owner);
    if (!others.size) return i.reply(eph(guild.id, tr('Personne à déconnecter'))).catch(() => {});
    const menu = new UserSelectMenuBuilder().setCustomId('tv_kicksel').setPlaceholder(tr('Membres à déconnecter')).setMinValues(1).setMaxValues(Math.min(25, others.size));
    return i
      .reply(box({ embeds: [mk(guild.id, tr('Choisis qui déconnecter'))], components: [new ActionRowBuilder().addComponents(menu)], flags: MessageFlags.Ephemeral }))
      .catch(() => {});
  }
  if (i.isUserSelectMenu() && i.customId === 'tv_kicksel') {
    const done = [];
    for (const id of i.values) {
      const m = ch.members.get(id);
      if (!m || id === room.owner) continue;
      if (room.private) await ch.permissionOverwrites.delete(id).catch(() => {});
      if (await m.voice.disconnect(tr('Déconnecté par {0}', i.user.tag)).then(() => true, () => false)) done.push(`<@${id}>`);
    }
    const extra = done.length && room.private ? tr('\n-# Le salon est privé : ils ne peuvent pas revenir') : '';
    return i.update(boxEdit({ embeds: [mk(guild.id, done.length ? tr('Déconnecté · {0}{1}', done.join(', '), extra) : tr('Aucun de ces membres n\'est dans ton salon'))] })).catch(() => {});
  }
});

client.on('interactionCreate', async (i) => {
  if (!i.isButton() || !i.guild || !i.customId.startsWith('verif:')) return;
  const role = i.guild.roles.cache.get(i.customId.slice(6));
  if (!role) return i.reply(eph(i.guildId, tr('Le rôle de vérification n\'existe plus'))).catch(() => {});
  if (i.member.roles.cache.has(role.id)) return i.reply(eph(i.guildId, tr('Tu es déjà vérifié'))).catch(() => {});
  const ok = await i.member.roles.add(role, tr('Vérification')).then(() => true, () => false);
  if (ok) console.log(tr('Verifie: {0}', i.user.username));
  return i.reply(eph(i.guildId, ok ? tr('Vérifié · tu as maintenant {0}', role) : tr('Impossible de te donner le rôle, préviens un admin'))).catch(() => {});
});

const DM_DELAY = 1500;
const pendingDms = new Map();
const dmJobs = new Map();

client.on('interactionCreate', async (i) => {
  if (!i.isButton() || !['dmall_confirm', 'dmall_cancel'].includes(i.customId) || !i.guild) return;
  const pending = pendingDms.get(i.message.id);
  if (!pending) return i.reply(eph(i.guildId, tr('Demande expirée'))).catch(() => {});
  if (i.user.id !== pending.userId) return i.reply(eph(i.guildId, tr('Ce n\'est pas ta demande'))).catch(() => {});
  pendingDms.delete(i.message.id);

  if (i.customId === 'dmall_cancel') {
    return i.update(boxEdit({ embeds: [mk(i.guildId, tr('Envoi annulé'))] })).catch(() => {});
  }
  if (dmJobs.has(i.guildId)) return i.update(boxEdit({ embeds: [mk(i.guildId, tr('Un envoi est déjà en cours'))] })).catch(() => {});

  const job = { stop: false };
  dmJobs.set(i.guildId, job);
  const total = pending.targets.length;
  let sent = 0;
  let failed = 0;
  const show = (title) =>
    i.message
      .edit(boxEdit({ embeds: [mk(i.guildId, tr('> **Envoyés :** {0}\n> **Échecs :** {1}\n> **Total :** {2}', sent, failed, total), title)] }))
      .catch(() => {});

  await i.update(boxEdit({ embeds: [mk(i.guildId, `0 / ${total}`, tr('Envoi en cours'))] })).catch(() => {});
  console.log(tr('DM all: {0} membres', total));

  for (const member of pending.targets) {
    if (job.stop) break;
    const ok = await member.send({ content: pending.text.replace(/\{user\}/gi, `<@${member.id}>`) }).then(
      () => true,
      (e) => {
        if (failed < 5) console.log(tr('DM echoue: {0} ({1})', member.user.username, e.code || e.message));
        return false;
      }
    );
    ok ? sent++ : failed++;
    if (sent + failed === 1 || (sent + failed) % 5 === 0) show(tr('Envoi en cours'));
    await new Promise((r) => setTimeout(r, DM_DELAY));
  }

  dmJobs.delete(i.guildId);
  await show(job.stop ? tr('Envoi arrêté') : tr('Envoi terminé'));
  sendLog(i.guild, 'commandes', tr('DM à tout le monde'), [tr('> **Par :** {0}', i.user), tr('> **Envoyés :** {0}', sent), tr('> **Échecs :** {0}', failed)], i.user);
  console.log(tr('DM all termine: {0} ok, {1} echecs', sent, failed));
});

client.on('interactionCreate', async (i) => {
  if (!i.guild) return;
  const isPick = i.isStringSelectMenu() && i.customId.startsWith('load_pick');
  const isBtn = i.isButton() && ['load_confirm', 'load_cancel'].includes(i.customId);
  if (!isPick && !isBtn) return;

  const pending = pendingLoads.get(i.message.id);
  if (!pending) return i.reply(eph(i.guildId, tr('Demande expirée'))).catch(() => {});
  if (i.user.id !== pending.userId) return i.reply(eph(i.guildId, tr('Ce n\'est pas ta demande'))).catch(() => {});

  if (isPick) {
    const name = i.values[0];
    const copy = readCopy(name);
    if (!copy || !canUseCopy(copy, i.user.id)) return i.reply(eph(i.guildId, tr('Fichier introuvable'))).catch(() => {});
    pending.name = name;
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('load_confirm').setLabel(tr('Confirmer')).setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('load_cancel').setLabel(tr('Annuler')).setStyle(ButtonStyle.Secondary)
    );
    const c = copy.meta.counts;
    const above = i.guild.roles.cache.filter((r) => !r.managed && r.id !== i.guildId && !r.editable).size;
    return i
      .update(boxEdit({
        embeds: [
          mk(
            i.guildId,
            [
              tr('> **Serveur :** {0}', copy.meta.name),
              tr('> **Enregistré :** {0}', ts(copy.meta.createdAt)),
              tr('> **Contenu :** {0} rôles · {1} catégories · {2} salons · {3} emojis', c.roles, c.categories, c.channels, c.emojis),
              '',
              tr('**Tous les salons et rôles de ce serveur vont être supprimés.** Cette action est irréversible.'),
              above ? tr('{0} rôles sont au-dessus du bot et resteront. Mets son rôle tout en haut avant de confirmer.', above) : '',
            ].join('\n').trim(),
            tr('Confirmer le chargement')
          ),
        ],
        components: [row],
      }))
      .catch(() => {});
  }

  pendingLoads.delete(i.message.id);
  if (i.customId === 'load_cancel') {
    return i.update(boxEdit({ embeds: [mk(i.guildId, tr('Chargement annulé'))] })).catch(() => {});
  }

  await i.update(boxEdit({ embeds: [mk(i.guildId, tr('Chargement en cours...'))] })).catch(() => {});
  const copy = pending.name && readCopy(pending.name);
  if (!copy?.channels.length) {
    return i.message.edit(boxEdit({ embeds: [mk(i.guildId, tr('Fichier introuvable ou vide. Rien n\'a été supprimé.'))] })).catch(() => {});
  }

  const guild = i.guild;
  const keepId = i.channelId;
  const progress = (t) => i.message.edit(boxEdit({ embeds: [mk(guild.id, t, tr('Chargement en cours'))] }));
  console.log(tr('Chargement {0} sur {1}', copy.meta.name, guild.name));

  const { errors, chanMap } = await applyCopy(guild, copy, keepId, progress);

  const firstText = [...chanMap.values()]
    .map((id) => guild.channels.cache.get(id))
    .find((c) => c?.type === ChannelType.GuildText);
  const summary = mk(
    guild.id,
    [
      tr('Copie de **{0}** terminée.', copy.meta.name),
      errors.length ? tr('\n**{0} éléments non copiés ou non supprimés**\n{1}', errors.length, cut(errors.slice(0, 20).join(', '), 900)) : '',
    ].join('\n'),
    tr('Serveur chargé')
  );
  if (firstText) await firstText.send({ content: `${i.user}`, embeds: [summary] }).catch(() => {});
  if (firstText) await guild.channels.cache.get(keepId)?.delete(tr('Chargement')).catch(() => {});
  console.log(tr('Chargement termine: {0}', guild.name));
});

client.on('interactionCreate', async (i) => {
  if (!i.isStringSelectMenu() || i.customId !== 'rolemenu' || !i.guild) return;
  const roleId = i.values[0];
  const role = i.guild.roles.cache.get(roleId);
  const member = await i.guild.members.fetch(i.user.id).catch(() => null);

  await i.update({ components: i.message.components }).catch(() => {});

  if (!role || !member || !role.editable || role.permissions.has(PermissionFlagsBits.Administrator)) {
    return i.followUp(eph(i.guildId, tr('Rôle indisponible'))).catch(() => {});
  }
  try {
    if (member.roles.cache.has(roleId)) {
      await member.roles.remove(role, tr('Menu de rôles'));
      await i.followUp(eph(i.guildId, tr('Rôle retiré : {0}', role)));
    } else {
      await member.roles.add(role, tr('Menu de rôles'));
      await i.followUp(eph(i.guildId, tr('Rôle ajouté : {0}', role)));
    }
  } catch {
    i.followUp(eph(i.guildId, tr('Impossible de modifier ce rôle'))).catch(() => {});
  }
});

const CONF_FILE = path.join(__dirname, 'confessions.json');
const CONF_TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const CONF_WAIT = 30 * 1000;
const CONF_IMAGES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
const confLast = new Map();
let confCount = {};
try {
  confCount = JSON.parse(fs.readFileSync(CONF_FILE, 'utf8'));
} catch {
  confCount = {};
}

const CONF_PANELS_FILE = path.join(__dirname, 'confessions-panneaux.json');
const confMoves = new Map();
let confPanels = {};
try {
  confPanels = JSON.parse(fs.readFileSync(CONF_PANELS_FILE, 'utf8'));
} catch {
  confPanels = {};
}

function confSetPanel(gid, message) {
  if (message) confPanels[gid] = { channel: message.channelId, message: message.id };
  else delete confPanels[gid];
  fs.writeFileSync(CONF_PANELS_FILE, JSON.stringify(confPanels, null, 2));
}

async function confMovePanel(guild) {
  const gid = guild.id;
  const saved = confPanels[gid];
  if (!saved || !cfg(gid, 'confession_bas')) return;
  const channel = guild.channels.cache.get(saved.channel);
  if (!channel) return confSetPanel(gid, null);
  let old;
  try {
    old = await channel.messages.fetch({ message: saved.message, force: true });
  } catch (e) {
    if (e.code === 10008) confSetPanel(gid, null);
    return;
  }
  const payload = confPanel(gid);
  const panel = await channel.send({ ...payload, flags: payload.flags | MessageFlags.SuppressNotifications });
  if (confPanels[gid]?.message !== saved.message) return panel.delete().catch(() => {});
  confSetPanel(gid, panel);
  await old.delete().catch(() => {});
}

function confQueueMove(guild) {
  const next = (confMoves.get(guild.id) ?? Promise.resolve())
    .then(() => confMovePanel(guild))
    .catch(() => console.error(tr('Impossible de remettre le panneau des confessions en bas')));
  confMoves.set(guild.id, next);
}

function confMissing(channel) {
  const perms = channel.permissionsFor(client.user.id);
  const needed = [
    [PermissionFlagsBits.ViewChannel, tr('voir le salon')],
    [PermissionFlagsBits.SendMessages, tr('envoyer des messages')],
    [PermissionFlagsBits.AttachFiles, tr('joindre des fichiers')],
    [PermissionFlagsBits.CreatePublicThreads, tr('créer des fils')],
    [PermissionFlagsBits.SendMessagesInThreads, tr('écrire dans les fils')],
  ];
  return needed.filter(([bit]) => !perms?.has(bit)).map(([, name]) => name);
}

function confButton(gid) {
  const button = new ButtonBuilder()
    .setCustomId('conf_new')
    .setLabel(String(cfg(gid, 'confession_bouton') || tr('Envoyer une confession')).slice(0, 80))
    .setStyle(ButtonStyle.Primary);
  const emoji = buttonEmoji(cfg(gid, 'confession_emoji'));
  if (emoji) button.setEmoji(emoji);
  return button;
}

function confBox(gid) {
  const container = new ContainerBuilder();
  if (color(gid) != null) container.setAccentColor(color(gid));
  return container;
}

function confPayload(container, files = []) {
  return { components: [container], files, flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } };
}

function confPanel(gid) {
  const text = [cfg(gid, 'confession_titre') && `## ${cfg(gid, 'confession_titre')}`, cfg(gid, 'confession_message')].filter(Boolean).join('\n');
  const container = confBox(gid);
  if (text) container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text.slice(0, 3900)));
  return confPayload(container.addActionRowComponents(new ActionRowBuilder().addComponents(confButton(gid))));
}

function confMessage(gid, { title, author, text, image, buttons }) {
  const line = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
  const container = confBox(gid)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(author ? `## ${title}\n${author}` : `## ${title}`))
    .addSeparatorComponents(line())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`\`\`\`\n${text.replace(/```/g, "'''")}\n\`\`\``));
  if (image) {
    container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${image.name}`)));
  }
  if (buttons) {
    container.addSeparatorComponents(line()).addActionRowComponents(
      new ActionRowBuilder().addComponents(
        confButton(gid),
        new ButtonBuilder().setCustomId('conf_reply').setLabel(tr('Répondre')).setEmoji('↩️').setStyle(ButtonStyle.Secondary)
      )
    );
  }
  return confPayload(container, image ? [image] : []);
}

function confModal(anonymous, target) {
  const reply = target !== 'new';
  return new ModalBuilder()
    .setCustomId(`conf_send:${anonymous}:${target}`)
    .setTitle(reply ? tr('Répondre à la confession') : tr('Envoyer une confession'))
    .addLabelComponents(
      new LabelBuilder()
        .setLabel(reply ? tr('Ta réponse') : tr('Ta confession'))
        .setTextInputComponent(new TextInputBuilder().setCustomId('text').setStyle(TextInputStyle.Paragraph).setMaxLength(2000).setRequired(true)),
      new LabelBuilder()
        .setLabel(tr('Image (optionnel)'))
        .setDescription(tr('Ajoute une image depuis ton appareil'))
        .setFileUploadComponent(new FileUploadBuilder().setCustomId('image').setMinValues(0).setMaxValues(1).setRequired(false))
    );
}

async function confSend(i, anonymous, target) {
  const { guild } = i;
  const gid = guild.id;
  const text = i.fields.getTextInputValue('text').trim();
  if (!text) return tr('Ton message est vide');

  const wait = (confLast.get(`${gid}:${i.user.id}`) || 0) + CONF_WAIT - Date.now();
  if (wait > 0) return tr('Attends encore {0} secondes', Math.ceil(wait / 1000));

  const ar = getAr(gid);
  if (ar.enabled && ar.antilink && findLink(guild, text)) return tr('Les liens sont interdits');
  if (ar.enabled && protectOn(gid, 'antibadword') && findBadword(gid, text)) return tr('Ton message contient un mot interdit');

  let image = null;
  const file = i.fields.getUploadedFiles('image')?.first();
  if (file) {
    const ext = CONF_IMAGES[String(file.contentType).split(';')[0]];
    if (!ext) return tr('Le fichier doit être une image (png, jpg, gif, webp)');
    if (file.size > 10 * 1024 * 1024) return tr('Image trop lourde (10 Mo maximum)');
    image = { attachment: file.url, name: `image.${ext}` };
  }

  const reply = target !== 'new';
  const channel = reply ? i.channel : guild.channels.cache.get(cfg(gid, 'confession_salon'));
  if (!channel) return tr('Salon des confessions non configuré');
  const author = anonymous ? null : tr('Par {0}', i.user);
  const key = `${gid}:${i.user.id}`;
  confLast.set(key, Date.now());

  try {
    if (reply) {
      const origin = await channel.messages.fetch(target);
      const thread =
        origin.thread ??
        (await guild.channels.fetch(target).catch(() => null)) ??
        (await origin.startThread({ name: confThreadName(gid) }));
      await thread.send(confMessage(gid, { title: anonymous ? tr('Réponse anonyme') : tr('Réponse'), author, text, image }));
      return tr('Réponse envoyée : {0}', thread);
    }

    const n = (confCount[gid] || 0) + 1;
    confCount[gid] = n;
    fs.writeFileSync(CONF_FILE, JSON.stringify(confCount, null, 2));
    const title = anonymous ? tr('Confession anonyme (#{0})', n) : tr('Confession (#{0})', n);
    const sent = await channel.send(confMessage(gid, { title, author, text, image, buttons: true }));
    await sent.startThread({ name: confThreadName(gid) }).catch(() => console.error(tr('Impossible de créer le fil de la confession')));
    confQueueMove(guild);
    return tr('Confession envoyée dans {0}', channel);
  } catch {
    confLast.delete(key);
    console.error(tr('Erreur confession'));
    return tr("Impossible d'envoyer, vérifie les permissions du bot");
  }
}

function confThreadName(gid) {
  return String(cfg(gid, 'confession_fil') || tr('Commentez la confession ici !')).slice(0, 100);
}

client.on('interactionCreate', async (i) => {
  if (!i.guild || !i.customId?.startsWith('conf_')) return;
  const [action, mode, target] = i.customId.split(':');

  if (i.isButton() && (action === 'conf_new' || action === 'conf_reply')) {
    const reply = action === 'conf_reply';
    if (!reply && !i.guild.channels.cache.has(cfg(i.guildId, 'confession_salon'))) {
      return i.reply(eph(i.guildId, tr('Salon des confessions non configuré'))).catch(() => {});
    }
    const id = reply ? i.message.id : 'new';
    const isPanel = !reply && !JSON.stringify(i.message.components).includes('conf_reply');
    if (isPanel && !confPanels[i.guildId]) confSetPanel(i.guildId, i.message);
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`conf_pick:1:${id}`).setLabel(tr('Anonyme')).setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`conf_pick:0:${id}`).setLabel(tr('Non anonyme')).setStyle(ButtonStyle.Secondary)
    );
    return i
      .reply({
        content: reply ? tr('Ta réponse sera-t-elle anonyme ?') : tr('Ta confession sera-t-elle anonyme ?'),
        components: [row],
        flags: MessageFlags.Ephemeral,
      })
      .catch(() => {});
  }

  if (i.isButton() && action === 'conf_pick') return i.showModal(confModal(mode, target)).catch(() => {});

  if (i.isModalSubmit() && action === 'conf_send') {
    await i.deferUpdate().catch(() => {});
    const result = await confSend(i, mode === '1', target);
    return i.editReply({ content: result, components: [], allowedMentions: { parse: [] } }).catch(() => {});
  }
});

const HELP = [
  {
    id: 'protect',
    name: tr('Protection'),
    cmds: [
      ['protect [on/off]', tr('Voir et régler toutes les protections')],
      ['antiraid on/off', tr('Activer ou couper toute la protection')],
      ...Object.entries(PROTECTS).map(([k, p]) => [k === 'antialt' ? tr('antialt 7 / off') : `${k} on/off`, p.label]),
      ['punish derank/kick/ban', tr('Sanction des protections')],
      [tr('wl @membre'), tr('Ajouter à la whitelist')],
      [tr('unwl @membre'), tr('Retirer de la whitelist')],
      ['wllist', tr('Voir la whitelist')],
      [tr('badword add/remove mot'), tr('Gérer les mots interdits')],
      ['raidmode on/off', tr('Expulser toutes les arrivées')],
      ['lockall', tr('Verrouiller tous les salons')],
      ['unlockall', tr('Rouvrir les salons verrouillés')],
    ],
  },
  {
    id: 'mod',
    name: tr('Modération'),
    cmds: [
      [tr('ban @membre [raison]'), tr('Bannir')],
      [tr('deban id'), tr('Débannir')],
      [tr('kick @membre [raison]'), tr('Expulser')],
      [tr('mute @membre 10m [raison]'), tr('Rendre muet')],
      [tr('unmute @membre'), tr('Rendre la parole')],
      [tr('warn @membre [raison]'), tr('Avertir')],
      [tr('warns @membre'), tr('Voir les avertissements')],
      [tr('unwarn @membre [numéro / all]'), tr('Retirer un avertissement')],
      [tr('bl @membre [raison]'), tr('Ban permanent, même après un déban')],
      ['unbl id', tr('Retirer de la blacklist')],
      ['bllist', tr('Voir la blacklist')],
      [tr('derank @membre'), tr('Retirer tous ses rôles')],
      [tr('nick @membre [pseudo]'), tr('Changer son pseudo')],
      ['clear 10', tr('Supprimer des messages')],
      ['snipe', tr('Dernier message supprimé')],
    ],
  },
  {
    id: 'channels',
    name: tr('Salons'),
    cmds: [
      ['lock', tr('Verrouiller le salon')],
      ['unlock', tr('Déverrouiller le salon')],
      ['hide', tr('Cacher le salon')],
      ['unhide', tr('Rendre le salon visible')],
      ['slowmode 10s / off', tr('Mode lent')],
      ['renew', tr('Recréer le salon à neuf')],
      [tr('vocalcreate idCatégorie'), tr('Vocaux temporaires « Join to create »')],
      [tr('verifch nom @rôle [texte]'), tr('Salon de vérification (joins une image)')],
    ],
  },
  {
    id: 'roles',
    name: tr('Rôles'),
    cmds: [
      [tr('addrole @membre @rôle'), tr('Donner un rôle')],
      [tr('delrole @membre @rôle'), tr('Retirer un rôle')],
      [tr('all @rôle'), tr('Donner un rôle à tous')],
      [tr('roleinfo @rôle'), tr('Infos du rôle')],
      [tr('rolemenu @rôle @rôle ...'), tr('Menu de rôles')],
      [tr('pingrole @qui @rôle'), tr('Autoriser un rôle à en ping un autre')],
      [tr('ping @rôle'), tr('Ping un rôle autorisé')],
      ['roleperso', tr('Panneau des rôles perso')],
      ['rolepersoclear', tr('Supprimer tous les rôles perso')],
      ['soutien', tr('Panneau du rôle soutien')],
      ['scan', tr('Vérifier le rôle soutien')],
      [tr('guild moi / ici / id / off'), tr('Guild qui donne le rôle soutien')],
    ],
  },
  {
    id: 'ranks',
    name: tr('Rangs et invitations'),
    cmds: [
      [tr('rank [@membre]'), tr('Voir son rang')],
      ['top', tr('Classement des messages')],
      [tr('top vocal'), tr('Classement vocal')],
      ['top invites', tr('Classement des invitations')],
      [tr('invites [@membre]'), tr('Voir ses invitations')],
      ['rankinfo', tr('Panneau des rangs')],
      [tr('rankset @role messages 100'), tr('Palier de messages')],
      [tr('rankset @role vocal 2'), tr('Palier d\'heures en vocal')],
      ['invrole', tr('Rôles gagnés avec les invitations')],
    ],
  },
  {
    id: 'gw',
    name: tr('Giveaways, tickets et confessions'),
    cmds: [
      [tr('giveaway 1h 1 [@role] lot'), tr('Lancer un giveaway')],
      ['gend id', tr('Terminer un giveaway')],
      ['reroll id', tr('Tirer un autre gagnant')],
      [tr('ticket [texte]'), tr('Panneau des tickets')],
      ['close', tr('Fermer le ticket')],
      [tr('confession #salon'), tr('Panneau des confessions')],
      ['confession bas on/off', tr('Remettre le panneau en bas après chaque confession')],
    ],
  },
  {
    id: 'utils',
    name: tr('Utilitaire'),
    cmds: [
      [tr('userinfo [@membre]'), tr('Infos du membre')],
      ['serverinfo', tr('Infos du serveur')],
      [tr('avatar [@membre]'), tr('Voir l\'avatar')],
      [tr('banner [@membre]'), tr('Voir la bannière')],
      ['botinfo', tr('Infos du bot')],
      ['rc', tr('Compteurs du serveur')],
      [tr('say message'), tr('Faire parler le bot')],
      [tr('embed titre | texte'), tr('Envoyer un embed')],
      [tr('sondage question | choix | choix'), tr('Créer un sondage')],
      ['emoji :emoji:', tr('Copier un emoji d\'un autre serveur')],
      [tr('copymessage id #salon'), tr('Copier un message')],
      [tr('offre nom'), tr('Message personnalisé (dossier `offres`)')],
      [tr('dmall message'), tr('MP à tous ({user} = mention)')],
    ],
  },
  {
    id: 'config',
    name: tr('Configuration'),
    cmds: [
      ['help [commande]', tr('Afficher cette aide')],
      ['config', tr('Voir les réglages')],
      [tr('set clé valeur'), tr('Modifier un réglage')],
      [tr('set clé reset'), tr('Remettre la valeur par défaut')],
      [tr('bienvenue #salon #salon-à-voir'), tr('Message de bienvenue')],
      ['logscreate', tr('Créer les salons de logs')],
      [tr('save [nom]'), tr('Enregistrer ce serveur dans un fichier')],
      ['load', tr('Remplacer ce serveur par un serveur enregistré')],
      ['backup', tr('Salons tampon + rôle admin de secours')],
      ['invitebot', tr('Lien d\'invitation du bot')],
      ['swl', tr('Serveurs autorisés (propriétaire du bot)')],
    ],
  },
];
HELP.at(-1).cmds[0][0] = tr('help [commande]');

function helpPanel(guild, userId, catId) {
  const p = cfg(guild.id, 'prefix') || '+';
  const cat = HELP.find((c) => c.id === catId);
  const total = HELP.reduce((n, c) => n + c.cmds.length, 0);
  const lines = cat
    ? cat.cmds.flatMap(([usage, text]) => [`\`${p}${usage}\` · ${text}`])
    : [
        tr('> **Préfixe :** `{0}`', p),
        tr('> **Commandes :** {0}', total),
        '',
        tr('**Catégories**'),
        ...HELP.map((c) => `**${c.name}** · ${c.cmds.length}`),
        '',
        tr('-# Choisis une catégorie · {0}help ban pour une commande', p),
      ];
  const menu = new StringSelectMenuBuilder()
    .setCustomId(`help:${userId}`)
    .setPlaceholder(tr('Choisis une catégorie...'))
    .addOptions(
      new StringSelectMenuOptionBuilder().setLabel(tr('Accueil')).setValue('home').setDefault(!cat),
      ...HELP.map((c) =>
        new StringSelectMenuOptionBuilder().setLabel(c.name).setDescription(tr('{0} commandes', c.cmds.length)).setValue(c.id).setDefault(c === cat)
      )
    );
  return {
    embeds: [mk(guild.id, lines.join('\n'), cat ? cat.name : tr('Aide'))],
    components: [new ActionRowBuilder().addComponents(menu)],
  };
}

client.on('interactionCreate', async (i) => {
  if (!i.guild || !i.isStringSelectMenu() || !i.customId.startsWith('help:')) return;
  if (i.customId.slice(5) !== i.user.id) return i.reply(eph(i.guildId, tr('Ce n\'est pas ta demande'))).catch(() => {});
  await i.update(boxEdit(helpPanel(i.guild, i.user.id, i.values[0]))).catch(() => {});
});

async function giveRole(msg, args, add) {
  const target = await getMember(msg.guild, args[0]);
  if (!target) return say(msg, tr('Membre introuvable'));
  const role = msg.guild.roles.cache.get(getId(args[1]));
  if (!role || role.id === msg.guild.id) return say(msg, tr('Rôle introuvable'));
  if (role.managed || !role.editable) return say(msg, tr('{0} ne peut pas être donné', role));
  const owner = msg.author.id === msg.guild.ownerId;
  if (!owner && role.position >= msg.member.roles.highest.position) return say(msg, tr('Permission refusée'));
  if (add && hasDanger(role.permissions.bitfield) && protectOn(msg.guild.id, 'antiperm') && !isTrusted(msg.guild, msg.author.id)) {
    return say(msg, tr('{0} a des permissions dangereuses', role));
  }
  await target.roles[add ? 'add' : 'remove'](role, tr('Par {0}', msg.author.tag));
  return say(msg, add ? tr('{0} donné à {1}', role, target) : tr('{0} retiré à {1}', role, target));
}

async function showImage(msg, args, banner) {
  const id = args[0] ? getId(args[0]) : msg.author.id;
  const user = id && (await client.users.fetch(id, { force: banner }).catch(() => null));
  if (!user) return say(msg, tr('Membre introuvable'));
  const url = banner ? user.bannerURL({ size: 1024 }) : user.displayAvatarURL({ size: 1024 });
  if (!url) return say(msg, tr('{0} n\'a pas de bannière', user));
  const embed = mk(msg.guild.id, null, banner ? tr('Bannière de {0}', user.username) : tr('Avatar de {0}', user.username)).setImage(url);
  return msg.reply({ embeds: [embed], allowedMentions: { parse: [], repliedUser: false } });
}

for (const key of Object.keys(PROTECTS)) {
  commands[key] = {
    perm: null,
    async run(msg, args) {
      const gid = msg.guild.id;
      const ar = getAr(gid);
      const v = (args[0] || '').toLowerCase();
      const days = key === 'antialt' && /^\d+$/.test(v) ? Number(v) : null;
      if (v !== 'on' && v !== 'off' && days === null) {
        const usage = key === 'antialt' ? tr('antialt 7 / off') : `${key} on/off`;
        return say(msg, `${dot(protectOn(gid, key))} ${PROTECTS[key].label}\n-# ${msg.prefix}${usage}`, key);
      }
      if (!PROTECTS[key].admin && !isTrusted(msg.guild, msg.author.id)) return say(msg, tr('Réservé au propriétaire du serveur et à la whitelist'));
      if (days !== null) {
        if (days < 1 || days > 365) return say(msg, tr('Nombre de jours entre 1 et 365'));
        ar.altDays = days;
      }
      const on = v !== 'off';
      setProtect(gid, key, on);
      saveArConfig();
      const text = `${dot(on)} ${PROTECTS[key].label}${key === 'antialt' && on ? tr(' (moins de {0} jours)', ar.altDays || ALT_DAYS) : ''}`;
      return say(msg, on && !ar.enabled ? `${text}\n${tr('Tout est désactivé · `{0}antiraid on`', msg.prefix)}` : text, key);
    },
  };
}

commands.unban = commands.deban;
commands.welcome = commands.bienvenue;
commands.bienvenida = commands.bienvenue;
commands.offer = commands.offre;
commands.poll = commands.sondage;
commands.encuesta = commands.sondage;
commands.ui = commands.userinfo;
commands.si = commands.serverinfo;
commands.pic = commands.avatar;
commands.pp = commands.avatar;
commands.secur = commands.protect;
commands.whitelist = commands.wl;
commands.sm = commands.slowmode;
commands.oferta = commands.offre;
commands.timeout = commands.mute;
commands.untimeout = commands.unmute;
commands.purge = commands.clear;
commands.aide = commands.help;
commands.gstart = commands.giveaway;
commands.gw = commands.giveaway;
commands.nuke = commands.renew;
commands.blacklist = commands.bl;
commands.unblacklist = commands.unbl;
commands.copymsg = commands.copymessage;
commands.copymesssage = commands.copymessage;

client.on('messageCreate', async (msg) => {
  if (msg.author.bot || !msg.guild) return;
  let prefix = cfg(msg.guild.id, 'prefix') || '+';
  const bang = /^!([a-z0-9_-]+)\s*$/i.exec(msg.content);
  if (bang && offerExists(bang[1])) prefix = '!';
  if (!msg.content.startsWith(prefix)) return;

  const body = msg.content.slice(prefix.length).trim();
  const args = body.split(/\s+/);
  const name = (args.shift() || '').toLowerCase();
  let cmd = Object.hasOwn(commands, name) ? commands[name] : null;
  if (!cmd && offerExists(name)) cmd = { run: (m) => sendOffer(m, name) };
  if (!cmd) return;
  msg.prefix = prefix;
  msg.rest = body.slice(name.length).trim();

  const PUBLIC = [commands.rank, commands.top, commands.invites, commands.ping, commands.userinfo, commands.serverinfo, commands.avatar, commands.banner];
  if (!PUBLIC.includes(cmd) && !msg.member?.permissions.has(PermissionFlagsBits.Administrator)) return;

  sendLog(
    msg.guild,
    'commandes',
    tr('Commande utilisée'),
    [tr('> **Par :** {0}', msg.author), tr('> **Salon :** {0}', msg.channel), tr('> **Commande :** `{0}`', cut(msg.content, 500))],
    msg.author
  );

  try {
    await cmd.run(msg, args);
  } catch {
    console.error(tr('Erreur commande: {0}', name));
    say(msg, tr('Erreur commande')).catch(() => {});
  }
});

client.on('error', () => console.error(tr('Erreur client')));
process.on('unhandledRejection', () => console.error(tr('Erreur inattendue')));

function saveStatsSync() {
  try {
    fs.writeFileSync(STATS_FILE, JSON.stringify(stats));
  } catch {}
}
process.on('SIGINT', () => {
  saveStatsSync();
  process.exit(0);
});
process.on('SIGHUP', () => {
  saveStatsSync();
  process.exit(0);
});
process.on('SIGTERM', () => {
  saveStatsSync();
  process.exit(0);
});

client.login(TOKEN);

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  FileText,
  Info,
  LogOut,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useInventoryContext } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type {
  ChatAttachment,
  ChatMessage,
  Conversation,
  UserProfile,
} from '../types/inventory';
import {
  addGroupMembers,
  createDirectConversation,
  createGroupConversation,
  deleteChatMessage,
  leaveGroupConversation,
  removeGroupMember,
  subscribeToConversationMessages,
  updateGroupDetails,
  uploadChatAttachment,
} from '../services/messagingService';

interface MessagesViewProps {
  initialConversationId?: string;
  initialMessageId?: string;
}

const EMOJIS = ['😀', '😂', '👍', '❤️', '🎉', '🔬', '🧪', '✅', '⚠️', '🙏', '🔥', '👏'];

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || '?'
  );
}

function threadKey(uid: string, otherId: string): string {
  return `dm_${[uid, otherId].sort().join('_')}`;
}

function formatConversationTime(iso: string | undefined, language: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const locale = language === 'fr' ? 'fr-FR' : 'en-GB';
  return sameDay
    ? date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(locale, { day: '2-digit', month: 'short' });
}

function formatMessageTime(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(language === 'fr' ? 'fr-FR' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const Avatar: React.FC<{
  user?: UserProfile;
  group?: boolean;
  size?: 'sm' | 'md' | 'lg';
}> = ({ user, group, size = 'md' }) => {
  const dimension = size === 'sm' ? 'h-7 w-7 text-[10px]' : size === 'lg' ? 'h-12 w-12 text-sm' : 'h-9 w-9 text-[11px]';
  return (
    <span
      className={`${dimension} flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ${
        group ? 'bg-slate-900 text-white' : 'bg-emerald-100 text-emerald-800'
      }`}
    >
      {group ? (
        <Users className="h-4 w-4" />
      ) : user?.avatarUrl ? (
        <img src={user.avatarUrl} alt={user.fullName} className="h-full w-full object-cover" />
      ) : (
        initials(user?.fullName || '?')
      )}
    </span>
  );
};

export const MessagesView: React.FC<MessagesViewProps> = ({
  initialConversationId,
  initialMessageId,
}) => {
  const {
    profile,
    allUsers,
    conversations,
    notifications,
    markConversationRead,
    sendChatMessageToConversation,
    markNotificationAsRead,
  } = useInventoryContext();
  const { tr, language } = useLanguage();

  const [selectedId, setSelectedId] = useState(initialConversationId || '');
  const [openedConversation, setOpenedConversation] = useState<Conversation | null>(null);
  const [conversationSearch, setConversationSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [groupDescriptionDraft, setGroupDescriptionDraft] = useState('');
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageSearch, setMessageSearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialConversationId) setSelectedId(initialConversationId);
  }, [initialConversationId]);

  const getUser = (uid: string) => allUsers.find((user) => user.uid === uid);

  const realIds = useMemo(
    () => new Set(conversations.map((conversation) => conversation.conversationId)),
    [conversations]
  );

  /**
   * Backward compatibility: the previous messaging implementation stored
   * direct messages as notification documents only. They remain visible as
   * virtual conversations without deleting or rewriting any data.
   */
  const legacyThreads = useMemo(() => {
    if (!profile) return [];
    const map = new Map<string, Conversation>();
    const legacy = notifications
      .filter((notification) => notification.type === 'DIRECT_MESSAGE' && !notification.relatedMessageId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    legacy.forEach((notification) => {
      const otherId =
        notification.createdByUserId === profile.uid
          ? notification.recipientUserId
          : notification.createdByUserId;
      if (!otherId || otherId === profile.uid) return;
      const conversationId = threadKey(profile.uid, otherId);
      const current = map.get(conversationId);
      const unreadInc =
        notification.recipientUserId === profile.uid && !notification.isRead ? 1 : 0;
      if (!current) {
        map.set(conversationId, {
          conversationId,
          type: 'DIRECT',
          memberIds: [profile.uid, otherId].sort(),
          adminIds: [],
          createdBy: otherId,
          createdAt: notification.createdAt,
          updatedAt: notification.createdAt,
          lastMessage: notification.message,
          lastMessageAt: notification.createdAt,
          lastMessageSenderId: notification.createdByUserId,
          lastMessageSenderName: notification.createdByName,
          readMarkers: {},
          unreadCounts: { [profile.uid]: unreadInc },
        });
      } else {
        current.updatedAt = notification.createdAt;
        current.lastMessage = notification.message;
        current.lastMessageAt = notification.createdAt;
        current.lastMessageSenderId = notification.createdByUserId;
        current.lastMessageSenderName = notification.createdByName;
        current.unreadCounts = {
          ...(current.unreadCounts || {}),
          [profile.uid]: (current.unreadCounts?.[profile.uid] || 0) + unreadInc,
        };
      }
    });
    return Array.from(map.values());
  }, [notifications, profile?.uid]);

  const displayConversations = useMemo(() => {
    const merged = [...conversations];
    legacyThreads.forEach((thread) => {
      if (!realIds.has(thread.conversationId)) merged.push(thread);
    });
    return merged.sort(
      (a, b) =>
        new Date(b.lastMessageAt || b.updatedAt || b.createdAt).getTime() -
        new Date(a.lastMessageAt || a.updatedAt || a.createdAt).getTime()
    );
  }, [conversations, legacyThreads, realIds]);

  const selectedConversation =
    displayConversations.find((conversation) => conversation.conversationId === selectedId) ||
    (openedConversation?.conversationId === selectedId ? openedConversation : undefined);

  const selectedIsReal = Boolean(
    selectedConversation &&
      (realIds.has(selectedConversation.conversationId) ||
        openedConversation?.conversationId === selectedConversation.conversationId)
  );

  useEffect(() => {
    if (selectedConversation?.type === 'GROUP') {
      setGroupNameDraft(selectedConversation.name || '');
      setGroupDescriptionDraft(selectedConversation.description || '');
    }
  }, [selectedConversation?.conversationId]);

  useEffect(() => {
    if (!selectedId || !selectedIsReal) {
      setMessages([]);
      return;
    }
    return subscribeToConversationMessages(
      selectedId,
      setMessages,
      () => setComposerError(tr('Could not load messages.', 'Impossible de charger les messages.'))
    );
  }, [selectedId, selectedIsReal]);

  const legacyMessages = useMemo(() => {
    if (!profile || !selectedConversation || selectedConversation.type !== 'DIRECT') return [];
    const membersKey = [...selectedConversation.memberIds].sort().join('_');
    return notifications
      .filter(
        (notification) =>
          notification.type === 'DIRECT_MESSAGE' &&
          !notification.relatedMessageId &&
          [notification.createdByUserId, notification.recipientUserId].sort().join('_') === membersKey
      )
      .map<ChatMessage>((notification) => ({
        messageId: `legacy_${notification.notificationId}`,
        conversationId: selectedConversation.conversationId,
        senderId: notification.createdByUserId,
        senderName: notification.createdByName || getUser(notification.createdByUserId)?.fullName || 'User',
        text: notification.message,
        createdAt: notification.createdAt,
        isLegacy: true,
      }));
  }, [notifications, selectedConversation?.conversationId, profile?.uid, allUsers]);

  const allMessages = useMemo(
    () =>
      [...messages, ...legacyMessages].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      ),
    [messages, legacyMessages]
  );

  const legacyUnreadIds = useMemo(() => {
    if (!profile || !selectedConversation || selectedIsReal) return [];
    const membersKey = [...selectedConversation.memberIds].sort().join('_');
    return notifications
      .filter(
        (notification) =>
          notification.type === 'DIRECT_MESSAGE' &&
          !notification.relatedMessageId &&
          !notification.isRead &&
          notification.recipientUserId === profile.uid &&
          [notification.createdByUserId, notification.recipientUserId].sort().join('_') === membersKey
      )
      .map((notification) => notification.notificationId);
  }, [notifications, selectedConversation?.conversationId, selectedIsReal, profile?.uid]);

  const unreadForMe =
    (profile && selectedConversation?.unreadCounts?.[profile.uid]) || 0;

  useEffect(() => {
    if (!profile || !selectedConversation) return;
    if (selectedIsReal && unreadForMe > 0) {
      void markConversationRead(selectedConversation.conversationId);
    }
    legacyUnreadIds.forEach((id) => markNotificationAsRead(id));
  }, [selectedId, selectedIsReal, unreadForMe, legacyUnreadIds.join('|'), profile?.uid]);

  const visibleMessages = useMemo(() => {
    const query = messageSearch.trim().toLowerCase();
    if (!query) return allMessages;
    return allMessages.filter(
      (message) =>
        message.text.toLowerCase().includes(query) ||
        message.senderName.toLowerCase().includes(query)
    );
  }, [allMessages, messageSearch]);

  useEffect(() => {
    if (initialMessageId) {
      const element = document.getElementById(`chat-msg-${initialMessageId}`);
      if (element) element.scrollIntoView({ block: 'center' });
      return;
    }
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [initialMessageId, visibleMessages.length, selectedId]);

  const conversationTitle = (conversation: Conversation): string => {
    if (conversation.type === 'GROUP') {
      return conversation.name || tr('Group', 'Groupe');
    }
    const otherId = conversation.memberIds.find((uid) => uid !== profile?.uid);
    return (otherId && getUser(otherId)?.fullName) || tr('Direct message', 'Message direct');
  };

  const conversationOtherUser = (conversation: Conversation): UserProfile | undefined => {
    if (conversation.type !== 'DIRECT') return undefined;
    const otherId = conversation.memberIds.find((uid) => uid !== profile?.uid);
    return otherId ? getUser(otherId) : undefined;
  };

  const filteredConversations = useMemo(() => {
    const query = conversationSearch.trim().toLowerCase();
    if (!query) return displayConversations;
    return displayConversations.filter((conversation) => {
      const title = conversationTitle(conversation).toLowerCase();
      const memberNames = conversation.memberIds
        .map((uid) => getUser(uid)?.fullName || '')
        .join(' ')
        .toLowerCase();
      return (
        title.includes(query) ||
        memberNames.includes(query) ||
        (conversation.lastMessage || '').toLowerCase().includes(query)
      );
    });
  }, [displayConversations, conversationSearch, allUsers, profile?.uid]);

  const people = useMemo(
    () =>
      allUsers
        .filter((user) => user.uid !== profile?.uid && user.status !== 'DEACTIVATED')
        .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || '')),
    [allUsers, profile?.uid]
  );

  const filteredPeople = useMemo(() => {
    const query = peopleSearch.trim().toLowerCase();
    if (!query) return people;
    return people.filter((user) =>
      [user.fullName, user.email, user.role].some((value) =>
        value?.toLowerCase().includes(query)
      )
    );
  }, [people, peopleSearch]);

  const ensureConversation = async (): Promise<Conversation> => {
    if (!profile || !selectedConversation) throw new Error('Conversation not selected.');
    if (selectedIsReal) return selectedConversation;
    const otherId = selectedConversation.memberIds.find((uid) => uid !== profile.uid);
    if (!otherId) throw new Error('Recipient not found.');
    const conversation = await createDirectConversation(profile, otherId);
    setOpenedConversation(conversation);
    setSelectedId(conversation.conversationId);
    return conversation;
  };

  const handleSelectConversation = (conversationId: string) => {
    setSelectedId(conversationId);
    setReplyTo(null);
    setAttachment(null);
    setDraft('');
    setComposerError(null);
    setShowMessageSearch(false);
    setMessageSearch('');
    setShowInfo(false);
  };

  const handleSend = async () => {
    if (!draft.trim() && !attachment) return;
    setComposerError(null);
    try {
      const conversation = await ensureConversation();
      await sendChatMessageToConversation({
        conversation,
        text: draft,
        replyTo,
        attachment,
      });
      setDraft('');
      setReplyTo(null);
      setAttachment(null);
      setShowEmoji(false);
    } catch (err) {
      setComposerError(
        err instanceof Error
          ? err.message
          : tr('Could not send message.', "Impossible d'envoyer le message.")
      );
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setComposerError(null);
    try {
      const conversation = await ensureConversation();
      const uploaded = await uploadChatAttachment(conversation.conversationId, file);
      setAttachment(uploaded);
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : tr('Could not attach file.', 'Impossible de joindre le fichier.')
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleStartDirect = async (user: UserProfile) => {
    if (!profile) return;
    try {
      const conversation = await createDirectConversation(profile, user.uid);
      setOpenedConversation(conversation);
      setSelectedId(conversation.conversationId);
      setShowNewChat(false);
      setPeopleSearch('');
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not open conversation.');
    }
  };

  const handleCreateGroup = async () => {
    if (!profile) return;
    if (!groupName.trim()) {
      setGroupError(tr('Enter a group name.', 'Entrez un nom de groupe.'));
      return;
    }
    if (groupMemberIds.length === 0) {
      setGroupError(tr('Select at least one member.', 'Sélectionnez au moins un membre.'));
      return;
    }
    setGroupError(null);
    try {
      const conversation = await createGroupConversation({
        creator: profile,
        name: groupName,
        description: groupDescription,
        memberIds: groupMemberIds,
      });
      setOpenedConversation(conversation);
      setSelectedId(conversation.conversationId);
      setShowNewGroup(false);
      setGroupName('');
      setGroupDescription('');
      setGroupMemberIds([]);
      setPeopleSearch('');
    } catch (err) {
      setGroupError(err instanceof Error ? err.message : 'Could not create group.');
    }
  };

  const handleSaveGroup = async () => {
    if (!selectedConversation || selectedConversation.type !== 'GROUP') return;
    if (!groupNameDraft.trim()) return;
    try {
      await updateGroupDetails(selectedConversation.conversationId, {
        name: groupNameDraft,
        description: groupDescriptionDraft,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not update group.');
    }
  };

  const handleAddMember = async (uid: string) => {
    if (!selectedConversation) return;
    try {
      await addGroupMembers(selectedConversation.conversationId, [uid]);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not add member.');
    }
  };

  const handleRemoveMember = async (uid: string) => {
    if (!selectedConversation) return;
    if (!window.confirm(tr('Remove this member?', 'Retirer ce membre ?'))) return;
    try {
      await removeGroupMember(selectedConversation, uid);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not remove member.');
    }
  };

  const handleLeaveGroup = async () => {
    if (!profile || !selectedConversation) return;
    if (!window.confirm(tr('Leave this group?', 'Quitter ce groupe ?'))) return;
    try {
      await leaveGroupConversation(selectedConversation, profile.uid);
      setSelectedId('');
      setOpenedConversation(null);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not leave group.');
    }
  };

  const handleDeleteMessage = async (message: ChatMessage) => {
    if (!selectedConversation || message.isLegacy) return;
    if (!window.confirm(tr('Delete this message?', 'Supprimer ce message ?'))) return;
    try {
      await deleteChatMessage(selectedConversation, message.messageId);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const isGroupAdmin = Boolean(
    profile &&
      selectedConversation?.type === 'GROUP' &&
      selectedConversation.adminIds.includes(profile.uid)
  );

  const availableGroupMembers = people.filter(
    (user) => !selectedConversation?.memberIds.includes(user.uid)
  );

  const sharedFiles = allMessages.filter((message) => message.attachment && !message.deleted);

  const readCount = (message: ChatMessage): number => {
    if (!selectedConversation || !profile) return 0;
    return Object.entries(selectedConversation.readMarkers || {}).filter(
      ([uid, readAt]) => uid !== profile.uid && readAt >= message.createdAt
    ).length;
  };

  const toggleGroupMember = (uid: string) => {
    setGroupMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const renderConversationRow = (conversation: Conversation) => {
    const active = conversation.conversationId === selectedId;
    const unread = (profile && conversation.unreadCounts?.[profile.uid]) || 0;
    const other = conversationOtherUser(conversation);
    return (
      <button
        key={conversation.conversationId}
        type="button"
        onClick={() => handleSelectConversation(conversation.conversationId)}
        className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors cursor-pointer ${
          active ? 'bg-emerald-50' : 'hover:bg-slate-50'
        }`}
      >
        <Avatar user={other} group={conversation.type === 'GROUP'} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[11px] font-semibold text-slate-900">
              {conversationTitle(conversation)}
            </span>
            <span className="shrink-0 text-[9px] text-slate-400">
              {formatConversationTime(
                conversation.lastMessageAt || conversation.updatedAt,
                language
              )}
            </span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className="truncate text-[10px] text-slate-500">
              {conversation.lastMessage || tr('No messages yet', 'Aucun message')}
            </span>
            {unread > 0 && (
              <span className="flex min-w-4 shrink-0 items-center justify-center rounded-full bg-[#1B8A2A] px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">
            {tr('Messages', 'Messages')}
          </h1>
          <p className="text-[11px] text-slate-500">
            {tr(
              'Private conversations and research groups',
              'Conversations privées et groupes de recherche'
            )}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowNewGroup(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" />
            {tr('New group', 'Nouveau groupe')}
          </button>
          <button
            type="button"
            onClick={() => setShowNewChat(true)}
            className="inline-flex items-center gap-1 rounded-md bg-[#1B8A2A] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            {tr('New message', 'Nouveau message')}
          </button>
        </div>
      </div>

      <div className="flex h-[calc(100vh-12rem)] min-h-[520px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        {/* LEFT: conversations */}
        <aside
          className={`${
            selectedId ? 'hidden md:flex' : 'flex'
          } w-full shrink-0 flex-col border-r border-slate-200 md:w-72 lg:w-80`}
        >
          <div className="border-b border-slate-200 p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={conversationSearch}
                onChange={(event) => setConversationSearch(event.target.value)}
                placeholder={tr('Search conversations...', 'Rechercher des conversations...')}
                className="w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-[11px] outline-none focus:border-[#1B8A2A] focus:bg-white"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-[11px] text-slate-500">
                {tr('No conversations yet.', 'Aucune conversation.')}
              </div>
            ) : (
              filteredConversations.map(renderConversationRow)
            )}
          </div>
        </aside>

        {/* CENTER: chat */}
        <section
          className={`${
            selectedId ? 'flex' : 'hidden md:flex'
          } min-w-0 flex-1 flex-col`}
        >
          {selectedConversation ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId('')}
                    className="rounded-full p-1 text-slate-500 hover:bg-slate-100 md:hidden cursor-pointer"
                    aria-label={tr('Back', 'Retour')}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <Avatar
                    user={conversationOtherUser(selectedConversation)}
                    group={selectedConversation.type === 'GROUP'}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-semibold text-slate-900">
                      {conversationTitle(selectedConversation)}
                    </div>
                    <div className="truncate text-[9px] text-slate-500">
                      {selectedConversation.type === 'GROUP'
                        ? tr(
                            `${selectedConversation.memberIds.length} members`,
                            `${selectedConversation.memberIds.length} membres`
                          )
                        : conversationOtherUser(selectedConversation)?.email ||
                          tr('Private conversation', 'Conversation privée')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMessageSearch((prev) => !prev);
                      setMessageSearch('');
                    }}
                    className={`rounded-full p-1.5 hover:bg-slate-100 cursor-pointer ${
                      showMessageSearch ? 'text-[#1B8A2A]' : 'text-slate-500'
                    }`}
                    aria-label={tr('Search messages', 'Rechercher des messages')}
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInfo((prev) => !prev)}
                    className={`rounded-full p-1.5 hover:bg-slate-100 cursor-pointer ${
                      showInfo ? 'text-[#1B8A2A]' : 'text-slate-500'
                    }`}
                    aria-label={tr('Conversation details', 'Détails de la conversation')}
                  >
                    <Info className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {showMessageSearch && (
                <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5">
                  <input
                    autoFocus
                    value={messageSearch}
                    onChange={(event) => setMessageSearch(event.target.value)}
                    placeholder={tr('Search in this conversation...', 'Rechercher dans cette conversation...')}
                    className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-[10px] outline-none focus:border-[#1B8A2A]"
                  />
                </div>
              )}

              <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-3">
                {visibleMessages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[11px] text-slate-500">
                    <MessageSquarePlus className="h-7 w-7 text-slate-300" />
                    {messageSearch
                      ? tr('No matching messages.', 'Aucun message correspondant.')
                      : tr('Start the conversation.', 'Commencez la conversation.')}
                  </div>
                ) : (
                  visibleMessages.map((message) => {
                    const own = message.senderId === profile?.uid;
                    const read = own ? readCount(message) : 0;
                    return (
                      <div
                        key={message.messageId}
                        id={`chat-msg-${message.messageId}`}
                        className={`group flex ${own ? 'justify-end' : 'justify-start'}`}
                      >
                        <div className="max-w-[88%] sm:max-w-[75%]">
                          {!own && selectedConversation.type === 'GROUP' && (
                            <div className="mb-0.5 pl-1 text-[9px] font-semibold text-slate-500">
                              {message.senderName}
                            </div>
                          )}
                          <div
                            className={`rounded-2xl px-3 py-2 text-[11px] leading-relaxed shadow-sm ${
                              own
                                ? 'rounded-br-sm bg-[#1B8A2A] text-white'
                                : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                            } ${
                              message.messageId === initialMessageId
                                ? 'ring-2 ring-amber-400 ring-offset-1'
                                : ''
                            }`}
                          >
                            {message.replyToId && (
                              <div
                                className={`mb-1 rounded border-l-2 px-2 py-1 text-[9px] ${
                                  own
                                    ? 'border-white/60 bg-white/15 text-white/90'
                                    : 'border-[#1B8A2A] bg-slate-50 text-slate-600'
                                }`}
                              >
                                <div className="font-semibold">
                                  {message.replyToSenderName || 'Reply'}
                                </div>
                                <div className="line-clamp-2">{message.replyToText}</div>
                              </div>
                            )}
                            {message.deleted ? (
                              <p className="italic opacity-70">
                                {tr('This message was deleted.', 'Ce message a été supprimé.')}
                              </p>
                            ) : (
                              message.text && (
                                <p className="whitespace-pre-wrap break-words">{message.text}</p>
                              )
                            )}
                            {message.attachment && !message.deleted && (
                              <div className="mt-1">
                                {message.attachment.contentType.startsWith('image/') ? (
                                  <a
                                    href={message.attachment.url}
                                    download={message.attachment.name}
                                    className="block"
                                  >
                                    <img
                                      src={message.attachment.url}
                                      alt={message.attachment.name}
                                      className="max-h-44 rounded-lg object-contain"
                                    />
                                  </a>
                                ) : null}
                                <a
                                  href={message.attachment.url}
                                  download={message.attachment.name}
                                  className={`mt-1 flex items-center gap-1.5 rounded px-2 py-1 text-[9px] underline ${
                                    own ? 'bg-white/15 text-white' : 'bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  <FileText className="h-3 w-3 shrink-0" />
                                  <span className="min-w-0 flex-1 truncate">
                                    {message.attachment.name}
                                  </span>
                                  <span className="shrink-0 opacity-70">
                                    {formatFileSize(message.attachment.size)}
                                  </span>
                                  <Download className="h-3 w-3 shrink-0" />
                                </a>
                              </div>
                            )}
                            <div
                              className={`mt-1 flex items-center justify-end gap-1 text-[8px] ${
                                own ? 'text-white/70' : 'text-slate-400'
                              }`}
                            >
                              {formatMessageTime(message.createdAt, language)}
                              {own && !message.isLegacy && (
                                <>
                                  {read > 0 ? (
                                    <CheckCheck className="h-3 w-3" />
                                  ) : (
                                    <Check className="h-3 w-3" />
                                  )}
                                  {selectedConversation.type === 'GROUP' && read > 0 && (
                                    <span>{read}</span>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                          {!message.deleted && (
                            <div
                              className={`mt-0.5 flex gap-2 text-[9px] text-slate-400 ${
                                own ? 'justify-end' : 'justify-start'
                              } opacity-60 sm:opacity-0 sm:group-hover:opacity-100`}
                            >
                              <button
                                type="button"
                                onClick={() => setReplyTo(message)}
                                className="inline-flex items-center gap-0.5 hover:text-slate-700 cursor-pointer"
                              >
                                <Reply className="h-2.5 w-2.5" />
                                {tr('Reply', 'Répondre')}
                              </button>
                              {own && !message.isLegacy && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(message)}
                                  className="inline-flex items-center gap-0.5 hover:text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="h-2.5 w-2.5" />
                                  {tr('Delete', 'Supprimer')}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              <div className="border-t border-slate-200 bg-white p-2 sm:p-2.5">
                {replyTo && (
                  <div className="mb-1.5 flex items-start justify-between gap-2 rounded border-l-2 border-[#1B8A2A] bg-slate-50 px-2 py-1 text-[9px] text-slate-600">
                    <div className="min-w-0">
                      <div className="font-semibold">{replyTo.senderName}</div>
                      <div className="truncate">{replyTo.text || replyTo.attachment?.name}</div>
                    </div>
                    <button type="button" onClick={() => setReplyTo(null)} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
                {attachment && (
                  <div className="mb-1.5 flex items-center gap-1.5 rounded bg-emerald-50 px-2 py-1 text-[9px] text-emerald-800">
                    <Paperclip className="h-3 w-3 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
                    <button type="button" onClick={() => setAttachment(null)} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
                {composerError && (
                  <div className="mb-1.5 rounded bg-rose-50 px-2 py-1 text-[9px] text-rose-700">
                    {composerError}
                  </div>
                )}
                <div className="relative flex items-end gap-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(event) => void handleFile(event.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    aria-label={tr('Attach file', 'Joindre un fichier')}
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEmoji((prev) => !prev)}
                    className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                    aria-label={tr('Emoji', 'Émoji')}
                  >
                    <Smile className="h-4 w-4" />
                  </button>
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        void handleSend();
                      }
                    }}
                    maxLength={2000}
                    placeholder={tr('Write a message...', 'Écrivez un message...')}
                    className="max-h-24 min-h-8 flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] outline-none focus:border-[#1B8A2A] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={(!draft.trim() && !attachment) || uploading}
                    className="rounded-full bg-[#1B8A2A] p-2 text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    aria-label={tr('Send', 'Envoyer')}
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                  {showEmoji && (
                    <div className="absolute bottom-10 left-8 z-10 grid w-44 grid-cols-6 gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                      {EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setDraft((prev) => prev + emoji);
                            setShowEmoji(false);
                          }}
                          className="rounded p-1 text-base hover:bg-slate-100 cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="mt-1 flex justify-between px-1 text-[8px] text-slate-400">
                  <span>{tr('Enter to send · Shift+Enter for a new line', 'Entrée pour envoyer · Maj+Entrée pour une nouvelle ligne')}</span>
                  <span>{draft.length}/2000</span>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-slate-500">
              <MessageSquarePlus className="h-9 w-9 text-slate-300" />
              <div className="text-xs font-semibold text-slate-700">
                {tr('Select a conversation', 'Sélectionnez une conversation')}
              </div>
              <p className="max-w-xs text-[11px]">
                {tr(
                  'Choose a conversation on the left or start a new private chat or group.',
                  'Choisissez une conversation à gauche ou démarrez un chat privé ou un groupe.'
                )}
              </p>
            </div>
          )}
        </section>

        {/* RIGHT: details */}
        {showInfo && selectedConversation && (
          <aside className="fixed inset-0 z-50 flex w-full flex-col overflow-y-auto border-l border-slate-200 bg-white xl:static xl:z-auto xl:w-72 xl:shrink-0">
            <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
              <span className="text-[11px] font-semibold text-slate-800">
                {tr('Details', 'Détails')}
              </span>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-4 p-3 text-[11px]">
              <div className="flex flex-col items-center gap-1.5 text-center">
                <Avatar
                  user={conversationOtherUser(selectedConversation)}
                  group={selectedConversation.type === 'GROUP'}
                  size="lg"
                />
                <div className="font-semibold text-slate-900">
                  {conversationTitle(selectedConversation)}
                </div>
                <div className="text-[10px] text-slate-500">
                  {selectedConversation.type === 'GROUP'
                    ? tr('Research group', 'Groupe de recherche')
                    : conversationOtherUser(selectedConversation)?.email || ''}
                </div>
              </div>

              {selectedConversation.type === 'GROUP' ? (
                <>
                  <div className="space-y-2 rounded-lg border border-slate-200 p-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-700">
                      <Pencil className="h-3 w-3" />
                      {tr('Group settings', 'Paramètres du groupe')}
                    </div>
                    <input
                      value={groupNameDraft}
                      onChange={(event) => setGroupNameDraft(event.target.value)}
                      disabled={!isGroupAdmin}
                      placeholder={tr('Group name', 'Nom du groupe')}
                      className="w-full rounded border border-slate-200 px-2 py-1 text-[10px] outline-none focus:border-[#1B8A2A] disabled:bg-slate-50"
                    />
                    <textarea
                      rows={2}
                      value={groupDescriptionDraft}
                      onChange={(event) => setGroupDescriptionDraft(event.target.value)}
                      disabled={!isGroupAdmin}
                      placeholder={tr('Description', 'Description')}
                      className="w-full resize-none rounded border border-slate-200 px-2 py-1 text-[10px] outline-none focus:border-[#1B8A2A] disabled:bg-slate-50"
                    />
                    {isGroupAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleSaveGroup()}
                        className="w-full rounded bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white hover:bg-slate-700 cursor-pointer"
                      >
                        {tr('Save changes', 'Enregistrer')}
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-slate-700">
                        {tr('Members', 'Membres')} ({selectedConversation.memberIds.length})
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {selectedConversation.memberIds.map((uid) => {
                        const user = getUser(uid);
                        const admin = selectedConversation.adminIds.includes(uid);
                        return (
                          <div key={uid} className="flex items-center gap-2 px-2 py-1.5">
                            <Avatar user={user} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[10px] font-medium text-slate-800">
                                {user?.fullName || uid}
                                {uid === profile?.uid ? ` (${tr('you', 'vous')})` : ''}
                              </div>
                              <div className="text-[8px] text-slate-400">
                                {admin ? tr('Administrator', 'Administrateur') : user?.role?.replace(/_/g, ' ')}
                              </div>
                            </div>
                            {isGroupAdmin && uid !== profile?.uid && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveMember(uid)}
                                className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                                aria-label={tr('Remove member', 'Retirer le membre')}
                              >
                                <UserMinus className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {isGroupAdmin && availableGroupMembers.length > 0 && (
                    <div>
                      <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-slate-700">
                        <UserPlus className="h-3 w-3" />
                        {tr('Add members', 'Ajouter des membres')}
                      </div>
                      <div className="max-h-32 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                        {availableGroupMembers.map((user) => (
                          <div key={user.uid} className="flex items-center gap-2 px-2 py-1.5">
                            <Avatar user={user} size="sm" />
                            <span className="min-w-0 flex-1 truncate text-[10px] text-slate-700">
                              {user.fullName}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleAddMember(user.uid)}
                              className="rounded p-0.5 text-slate-400 hover:bg-emerald-50 hover:text-[#1B8A2A] cursor-pointer"
                              aria-label={tr('Add member', 'Ajouter le membre')}
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleLeaveGroup()}
                    className="flex w-full items-center justify-center gap-1 rounded border border-rose-200 px-2 py-1.5 text-[10px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <LogOut className="h-3 w-3" />
                    {tr('Leave group', 'Quitter le groupe')}
                  </button>
                </>
              ) : (
                <div className="rounded-lg border border-slate-200 p-2 text-[10px] text-slate-600">
                  <div className="font-semibold text-slate-800">
                    {conversationOtherUser(selectedConversation)?.fullName}
                  </div>
                  <div className="mt-0.5 text-slate-500">
                    {conversationOtherUser(selectedConversation)?.role?.replace(/_/g, ' ')}
                  </div>
                  <div className="mt-0.5 break-all text-slate-400">
                    {conversationOtherUser(selectedConversation)?.email}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-slate-700">
                  <Paperclip className="h-3 w-3" />
                  {tr('Shared files', 'Fichiers partagés')} ({sharedFiles.length})
                </div>
                {sharedFiles.length === 0 ? (
                  <p className="rounded border border-dashed border-slate-200 p-2 text-[9px] text-slate-400">
                    {tr('No files shared yet.', 'Aucun fichier partagé.')}
                  </p>
                ) : (
                  <div className="space-y-1">
                    {sharedFiles.map((message) => (
                      <a
                        key={message.messageId}
                        href={message.attachment!.url}
                        download={message.attachment!.name}
                        className="flex items-center gap-1.5 rounded border border-slate-200 px-2 py-1 text-[9px] text-slate-600 hover:bg-slate-50"
                      >
                        <FileText className="h-3 w-3 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{message.attachment!.name}</span>
                        <Download className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* NEW DIRECT MESSAGE MODAL */}
      {showNewChat && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4"
          onMouseDown={() => setShowNewChat(false)}
        >
          <div
            className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-xl bg-white shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  {tr('New conversation', 'Nouvelle conversation')}
                </h3>
                <p className="text-[10px] text-slate-500">
                  {tr('Select a laboratory member', 'Sélectionnez un membre du laboratoire')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewChat(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="border-b border-slate-100 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  autoFocus
                  value={peopleSearch}
                  onChange={(event) => setPeopleSearch(event.target.value)}
                  placeholder={tr('Search by name, email or role...', 'Rechercher par nom, email ou rôle...')}
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-[11px] outline-none focus:border-[#1B8A2A] focus:bg-white"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {filteredPeople.length === 0 ? (
                <p className="p-6 text-center text-[11px] text-slate-500">
                  {tr('No members found.', 'Aucun membre trouvé.')}
                </p>
              ) : (
                filteredPeople.map((user) => (
                  <button
                    key={user.uid}
                    type="button"
                    onClick={() => void handleStartDirect(user)}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left hover:bg-slate-50 cursor-pointer"
                  >
                    <Avatar user={user} />
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] font-semibold text-slate-800">
                        {user.fullName}
                      </span>
                      <span className="block truncate text-[9px] text-slate-500">
                        {user.role.replace(/_/g, ' ').toLowerCase()} · {user.email}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* NEW GROUP MODAL */}
      {showNewGroup && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4"
          onMouseDown={() => setShowNewGroup(false)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  {tr('Create a group', 'Créer un groupe')}
                </h3>
                <p className="text-[10px] text-slate-500">
                  {tr('You become the group administrator', 'Vous devenez administrateur du groupe')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewGroup(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {groupError && (
                <div className="rounded bg-rose-50 px-2 py-1.5 text-[10px] text-rose-700">
                  {groupError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-[10px] font-semibold text-slate-700">
                  {tr('Group name', 'Nom du groupe')}
                </label>
                <input
                  value={groupName}
                  maxLength={80}
                  onChange={(event) => setGroupName(event.target.value)}
                  placeholder={tr('e.g. Synthesis team', 'ex. Équipe de synthèse')}
                  className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-[11px] outline-none focus:border-[#1B8A2A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-semibold text-slate-700">
                  {tr('Description', 'Description')}
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={groupDescription}
                  onChange={(event) => setGroupDescription(event.target.value)}
                  placeholder={tr('What is this group for?', 'À quoi sert ce groupe ?')}
                  className="w-full resize-none rounded border border-slate-200 px-2.5 py-1.5 text-[11px] outline-none focus:border-[#1B8A2A]"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[10px] font-semibold text-slate-700">
                    {tr('Members', 'Membres')}
                  </label>
                  <span className="text-[9px] text-slate-500">
                    {groupMemberIds.length} {tr('selected', 'sélectionné(s)')}
                  </span>
                </div>
                <div className="relative mb-1.5">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={peopleSearch}
                    onChange={(event) => setPeopleSearch(event.target.value)}
                    placeholder={tr('Search members...', 'Rechercher des membres...')}
                    className="w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-[10px] outline-none focus:border-[#1B8A2A] focus:bg-white"
                  />
                </div>
                <div className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                  {filteredPeople.length === 0 ? (
                    <p className="p-3 text-center text-[10px] text-slate-500">
                      {tr('No members found.', 'Aucun membre trouvé.')}
                    </p>
                  ) : (
                    filteredPeople.map((user) => {
                      const checked = groupMemberIds.includes(user.uid);
                      return (
                        <button
                          key={user.uid}
                          type="button"
                          onClick={() => toggleGroupMember(user.uid)}
                          className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left cursor-pointer ${
                            checked ? 'bg-emerald-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <Avatar user={user} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[10px] font-medium text-slate-800">
                              {user.fullName}
                            </span>
                            <span className="block truncate text-[9px] text-slate-500">
                              {user.role.replace(/_/g, ' ').toLowerCase()}
                            </span>
                          </span>
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full border text-white ${
                              checked ? 'border-[#1B8A2A] bg-[#1B8A2A]' : 'border-slate-300'
                            }`}
                          >
                            {checked && <Check className="h-2.5 w-2.5" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 p-3">
              <button
                type="button"
                onClick={() => void handleCreateGroup()}
                disabled={!groupName.trim() || groupMemberIds.length === 0}
                className="w-full rounded-full bg-[#1B8A2A] px-4 py-2 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {tr('Create group', 'Créer le groupe')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

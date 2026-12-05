import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  ChatAttachment,
  ChatMessage,
  Conversation,
  UserProfile,
} from '../types/inventory';

export const MAX_ATTACHMENT_BYTES = 600 * 1024;

export function subscribeToUserConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
  onError: (error: unknown) => void
) {
  return onSnapshot(
    query(collection(db, 'conversations'), where('memberIds', 'array-contains', uid)),
    (snap) => {
      const list = snap.docs
        .map((entry) => entry.data() as Conversation)
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime()
        );
      onData(list);
    },
    onError
  );
}

export function subscribeToConversationMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onError: (error: unknown) => void
) {
  return onSnapshot(
    query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'asc')
    ),
    (snap) => {
      onData(snap.docs.map((entry) => entry.data() as ChatMessage));
    },
    onError
  );
}

export async function createDirectConversation(
  currentUser: UserProfile,
  otherUserId: string
): Promise<Conversation> {
  const memberIds = [currentUser.uid, otherUserId].sort();
  const conversationId = `dm_${memberIds.join('_')}`;
  const ref = doc(db, 'conversations', conversationId);
  const existing = await getDoc(ref);
  if (existing.exists()) return existing.data() as Conversation;

  const now = new Date().toISOString();
  const conversation: Conversation = {
    conversationId,
    type: 'DIRECT',
    memberIds,
    adminIds: [],
    createdBy: currentUser.uid,
    createdAt: now,
    updatedAt: now,
    readMarkers: {},
    unreadCounts: {
      [currentUser.uid]: 0,
      [otherUserId]: 0,
    },
  };
  await setDoc(ref, conversation);
  return conversation;
}

export async function createGroupConversation(params: {
  creator: UserProfile;
  name: string;
  description?: string;
  memberIds: string[];
}): Promise<Conversation> {
  const ref = doc(collection(db, 'conversations'));
  const now = new Date().toISOString();
  const memberIds = Array.from(
    new Set([params.creator.uid, ...params.memberIds.filter(Boolean)])
  );
  const unreadCounts: Record<string, number> = {};
  memberIds.forEach((uid) => {
    unreadCounts[uid] = 0;
  });

  const conversation: Conversation = {
    conversationId: ref.id,
    type: 'GROUP',
    name: params.name.trim().slice(0, 80),
    description: (params.description || '').trim().slice(0, 240),
    memberIds,
    adminIds: [params.creator.uid],
    createdBy: params.creator.uid,
    createdAt: now,
    updatedAt: now,
    readMarkers: {},
    unreadCounts,
  };
  await setDoc(ref, conversation);
  return conversation;
}

export async function sendChatMessage(params: {
  conversation: Conversation;
  sender: UserProfile;
  text: string;
  replyTo?: ChatMessage | null;
  attachment?: ChatAttachment | null;
}): Promise<ChatMessage> {
  const { conversation, sender, replyTo, attachment } = params;
  const text = params.text.trim();
  if (!text && !attachment) throw new Error('Write a message or attach a file.');

  const now = new Date().toISOString();
  const messageRef = doc(
    collection(db, 'conversations', conversation.conversationId, 'messages')
  );
  const message: ChatMessage = {
    messageId: messageRef.id,
    conversationId: conversation.conversationId,
    senderId: sender.uid,
    senderName: sender.fullName,
    text,
    createdAt: now,
    ...(replyTo
      ? {
          replyToId: replyTo.messageId,
          replyToText: (replyTo.text || (replyTo.attachment ? `📎 ${replyTo.attachment.name}` : ''))
            .slice(0, 180),
          replyToSenderName: replyTo.senderName,
        }
      : {}),
    ...(attachment ? { attachment } : {}),
  };

  const preview = (text || `📎 ${attachment?.name || 'Attachment'}`).slice(0, 180);

  await runTransaction(db, async (transaction) => {
    const conversationRef = doc(db, 'conversations', conversation.conversationId);
    const snap = await transaction.get(conversationRef);
    if (!snap.exists()) throw new Error('Conversation not found.');
    const latest = snap.data() as Conversation;
    if (!latest.memberIds.includes(sender.uid)) {
      throw new Error('You are not a member of this conversation.');
    }

    const unreadCounts: Record<string, number> = { ...(latest.unreadCounts || {}) };
    latest.memberIds.forEach((uid) => {
      unreadCounts[uid] = uid === sender.uid ? 0 : (unreadCounts[uid] || 0) + 1;
    });
    const readMarkers: Record<string, string> = {
      ...(latest.readMarkers || {}),
      [sender.uid]: now,
    };

    transaction.set(messageRef, message);
    transaction.update(conversationRef, {
      lastMessage: preview,
      lastMessageAt: now,
      lastMessageId: message.messageId,
      lastMessageSenderId: sender.uid,
      lastMessageSenderName: sender.fullName,
      updatedAt: now,
      unreadCounts,
      readMarkers,
    });
  });

  return message;
}

export async function markConversationRead(
  conversationId: string,
  uid: string
): Promise<void> {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'conversations', conversationId), {
    [`readMarkers.${uid}`]: now,
    [`unreadCounts.${uid}`]: 0,
  });
}

export async function updateGroupDetails(
  conversationId: string,
  updates: { name: string; description?: string }
): Promise<void> {
  await updateDoc(doc(db, 'conversations', conversationId), {
    name: updates.name.trim().slice(0, 80),
    description: (updates.description || '').trim().slice(0, 240),
    updatedAt: new Date().toISOString(),
  });
}

export async function addGroupMembers(
  conversationId: string,
  memberIds: string[]
): Promise<void> {
  const cleanIds = Array.from(new Set(memberIds.filter(Boolean)));
  if (cleanIds.length === 0) return;
  const updates: Record<string, unknown> = {
    memberIds: arrayUnion(...cleanIds),
    updatedAt: new Date().toISOString(),
  };
  cleanIds.forEach((uid) => {
    updates[`unreadCounts.${uid}`] = 0;
  });
  await updateDoc(doc(db, 'conversations', conversationId), updates);
}

export async function removeGroupMember(
  conversation: Conversation,
  memberId: string
): Promise<void> {
  const memberIds = conversation.memberIds.filter((uid) => uid !== memberId);
  const adminIds = conversation.adminIds.filter((uid) => uid !== memberId);
  await updateDoc(doc(db, 'conversations', conversation.conversationId), {
    memberIds,
    adminIds,
    updatedAt: new Date().toISOString(),
    [`unreadCounts.${memberId}`]: deleteField(),
    [`readMarkers.${memberId}`]: deleteField(),
  });
}

export async function leaveGroupConversation(
  conversation: Conversation,
  uid: string
): Promise<void> {
  const memberIds = conversation.memberIds.filter((memberId) => memberId !== uid);
  const adminIds = conversation.adminIds.filter((adminId) => adminId !== uid);
  if (adminIds.length === 0 && memberIds.length > 0) {
    adminIds.push(memberIds[0]);
  }
  await updateDoc(doc(db, 'conversations', conversation.conversationId), {
    memberIds,
    adminIds,
    updatedAt: new Date().toISOString(),
    [`unreadCounts.${uid}`]: deleteField(),
    [`readMarkers.${uid}`]: deleteField(),
  });
}

export async function deleteChatMessage(
  conversation: Conversation,
  messageId: string
): Promise<void> {
  const now = new Date().toISOString();
  await updateDoc(
    doc(db, 'conversations', conversation.conversationId, 'messages', messageId),
    {
      text: '',
      deleted: true,
      deletedAt: now,
    }
  );
  if (conversation.lastMessageId === messageId) {
    await updateDoc(doc(db, 'conversations', conversation.conversationId), {
      lastMessage: 'Message deleted',
      lastMessageAt: now,
    });
  }
}

export async function uploadChatAttachment(
  _conversationId: string,
  file: File
): Promise<ChatAttachment> {
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error('File is too large. Maximum size is 600 KB.');
  }
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
  return {
    name: file.name,
    url,
    size: file.size,
    contentType: file.type || 'application/octet-stream',
  };
}

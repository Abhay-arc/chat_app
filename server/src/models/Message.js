import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    name: { type: String, required: true },
    size: { type: Number, default: 0 },
    type: { type: String, default: 'application/octet-stream' },
    isImage: { type: Boolean, default: false },
  },
  { _id: false }
);

const reactionSchema = new mongoose.Schema(
  {
    emoji: { type: String, required: true },
    userIds: [{ type: String, ref: 'User' }],
  },
  { _id: false }
);

const readReceiptSchema = new mongoose.Schema(
  {
    userId: { type: String, ref: 'User', required: true },
    readAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => new mongoose.Types.ObjectId().toString(),
    },
    conversationId: {
      type: String,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    senderId: {
      type: String,
      ref: 'User',
      required: true,
    },
    body: {
      type: String,
      default: '',
    },
    attachments: [attachmentSchema],
    replyToId: {
      type: String,
      ref: 'Message',
      default: null,
    },
    reactions: [reactionSchema],
    readBy: [readReceiptSchema],
    editedAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ body: 'text' });

const Message = mongoose.models.Message || mongoose.model('Message', messageSchema);
export default Message;

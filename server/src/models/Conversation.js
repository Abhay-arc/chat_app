import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => new mongoose.Types.ObjectId().toString(),
    },
    type: {
      type: String,
      enum: ['dm', 'group'],
      required: true,
      default: 'dm',
    },
    name: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      default: '',
      maxlength: [250, 'Description cannot exceed 250 characters'],
    },
    memberIds: [
      {
        type: String,
        ref: 'User',
        required: true,
      },
    ],
    adminIds: [
      {
        type: String,
        ref: 'User',
      },
    ],
    lastMessage: {
      body: { type: String, default: '' },
      senderId: { type: String, ref: 'User' },
      senderName: { type: String, default: '' },
      createdAt: { type: Date, default: Date.now },
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    pinnedMessageIds: [
      {
        type: String,
        ref: 'Message',
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

conversationSchema.index({ memberIds: 1 });
conversationSchema.index({ lastMessageAt: -1 });

const Conversation = mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);
export default Conversation;

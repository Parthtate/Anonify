import mongoose, { Schema } from 'mongoose';

/**
 * A note someone reported, kept so the filter can be improved.
 *
 * Deliberately holds no link to the reporter and none to the sender. There is no
 * sender identity to store, and storing the recipient would turn a training corpus
 * into a record of who received what. The text and the time are enough to retrain on.
 *
 * It is a separate collection rather than a flag on the message because reporting
 * removes the note from the inbox: a flag would be deleted along with it, and the
 * label — a real example of abuse the classifier let through — is the entire point.
 */
export interface ReportDoc {
  content: string;
  /** What the classifier scored it at the moment it was reported, 0 to 1. */
  score: number;
  reportedAt: Date;
}

const ReportSchema = new Schema<ReportDoc>(
  {
    content: { type: String, required: true },
    // Kept so the retraining pass can see how badly the model missed. A report on a
    // note that already scored 0.6 is a threshold problem; one that scored 0.02 is a
    // vocabulary problem.
    score: { type: Number, required: true },
    reportedAt: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false }
);

const ReportModel =
  (mongoose.models.Report as mongoose.Model<ReportDoc>) ||
  mongoose.model<ReportDoc>('Report', ReportSchema);

export default ReportModel;

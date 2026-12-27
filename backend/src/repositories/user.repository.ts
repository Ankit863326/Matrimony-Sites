import { User } from "../models/index.js";

export const userRepository = {
  async findById(userId: string) {
    return User.findById(userId).select("+emailVerificationLockedUntil");
  },

  async setEmailVerificationLock(userId: string, lockedUntil: Date): Promise<void> {
    await User.updateOne({ _id: userId }, { $set: { emailVerificationLockedUntil: lockedUntil } });
  },

  async markEmailVerified(userId: string): Promise<void> {
    await User.updateOne(
      { _id: userId },
      { $set: { isEmailVerified: true }, $unset: { emailVerificationLockedUntil: 1 } },
    );
  },

  async deleteById(userId: string): Promise<void> {
    await User.deleteOne({ _id: userId });
  },
};

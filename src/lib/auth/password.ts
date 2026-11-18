import bcrypt from "bcrypt";

const BCRYPT_SALT_ROUNDS = 12;
const MAX_PASSWORD_BYTES = 72;

export function validatePassword(password: string): void {
  if (Array.from(password).length < 8) {
    throw new Error("パスワードは8文字以上にしてください。");
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error("パスワードには英大文字・英小文字・数字をすべて含めてください。");
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    throw new Error("bcryptで使用できるパスワードはUTF-8で72バイト以内です。");
  }
}

export async function hashPassword(password: string): Promise<string> {
  validatePassword(password);
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return false;
  }
  return bcrypt.compare(password, hash);
}

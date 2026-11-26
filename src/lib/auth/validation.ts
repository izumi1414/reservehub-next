import { z } from "zod";

export const nameSchema = z
  .string()
  .trim()
  .min(1, "氏名を入力してください。")
  .max(100, "氏名は100文字以内にしてください。");

export const emailSchema = z
  .string()
  .trim()
  .max(255, "メールアドレスは255文字以内にしてください。")
  .email("有効なメールアドレスを入力してください。")
  .transform((email) => email.toLowerCase());

export const newPasswordSchema = z
  .string()
  .refine((password) => Array.from(password).length >= 8, "パスワードは8文字以上にしてください。")
  .regex(/[A-Z]/, "パスワードには英大文字を含めてください。")
  .regex(/[a-z]/, "パスワードには英小文字を含めてください。")
  .regex(/[0-9]/, "パスワードには数字を含めてください。")
  .refine((password) => Buffer.byteLength(password, "utf8") <= 72, {
    message: "bcryptで使用できるパスワードはUTF-8で72バイト以内です。",
  });

const passwordSchema = z
  .string()
  .min(1, "パスワードを入力してください。")
  .refine((password) => Buffer.byteLength(password, "utf8") <= 72, {
    message: "bcryptで使用できるパスワードはUTF-8で72バイト以内です。",
  });

export const signupSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: newPasswordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

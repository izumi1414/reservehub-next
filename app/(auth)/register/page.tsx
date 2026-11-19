import type { Metadata } from "next";
import { AuthTitle } from "../_components/auth-ui";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "会員登録 | ReserveHub" };

export default function RegisterPage() {
  return (
    <>
      <AuthTitle>会員登録</AuthTitle>
      <RegisterForm />
    </>
  );
}

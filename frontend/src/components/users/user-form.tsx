"use client";

import { Input, Select } from "@/components/ui/form-fields";
import { ModalForm } from "@/components/ui/modal-form";
import { api } from "@/lib/api/client";
import { roleLabels, toOptions } from "@/lib/labels";
import { useForm, type FormErrors } from "@/lib/use-form";
import type { Role, User, UserInput } from "@/types/users";

// `role` is empty until one is selected.
type Values = { name: string; email: string; role: Role | ""; password: string };

const roleOptions = toOptions(roleLabels);

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

function validate(values: Values, isNew: boolean): FormErrors<Values> {
  const errors: FormErrors<Values> = {};
  if (!values.name.trim()) errors.name = "Ad girin.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = "Geçerli bir e-posta adresi girin, örneğin ad@ciftlik.com.";
  }
  if (!values.role) errors.role = "Rol seçin.";
  if (isNew && !values.password) {
    errors.password = "Şifre girin.";
  } else if (values.password && values.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalıdır.`;
  } else if (values.password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `Şifre en fazla ${PASSWORD_MAX_LENGTH} karakter olabilir.`;
  }
  return errors;
}

/** Only what differs from the saved user, so that saving does not undo someone else's edit. */
function getChanges(user: User, input: UserInput): Partial<UserInput> {
  return {
    ...(input.name !== user.name && { name: input.name }),
    ...(input.email !== user.email && { email: input.email }),
    ...(input.role !== user.role && { role: input.role }),
    ...(input.password && { password: input.password }),
  };
}

interface UserFormProps {
  /** The user to edit, or undefined to create one. */
  user?: User;
  onSaved: (user: User) => void;
  onCancel: () => void;
}

export function UserForm({ user, onSaved, onCancel }: UserFormProps) {
  const { bind, ...form } = useForm<Values>({
    initialValues: {
      name: user?.name ?? "",
      email: user?.email ?? "",
      role: user?.role ?? "",
      password: "",
    },
    validate: (values) => validate(values, !user),
    onSubmit: async (values) => {
      const input: UserInput = {
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        role: values.role as Role,
        password: values.password,
      };
      onSaved(
        user
          ? await api.patch<User>(`/users/${user.id}`, getChanges(user, input))
          : await api.post<User>("/users", input),
      );
    },
  });

  return (
    <ModalForm
      {...form}
      submitLabel={user ? "Değişiklikleri kaydet" : "Kullanıcı ekle"}
      onCancel={onCancel}
    >
      <Input label="Ad soyad" required autoComplete="off" {...bind("name")} />
      <Input label="E-posta" type="email" required autoComplete="off" {...bind("email")} />
      <Select label="Rol" required placeholder="Seçin" options={roleOptions} {...bind("role")} />
      <Input
        label={user ? "Yeni şifre" : "Şifre"}
        type="password"
        required={!user}
        autoComplete="new-password"
        hint={
          user
            ? "Boş bırakırsanız şifre değişmez (en az 8 karakter)."
            : "En az 8 karakter girin."
        }
        {...bind("password")}
      />
    </ModalForm>
  );
}

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { api } from "../api";
import { useSession } from "../session";
import { Button, Dialog, ErrorNote, fieldErrors, Page, TextField, useToast } from "../ui";

export function Account() {
  const { user } = useSession();
  const form = useRef<HTMLFormElement>(null);
  const [deleting, setDeleting] = useState(false);
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const password = useMutation({ mutationFn: (body: unknown) => api("auth/password", { method: "POST", body }), onSuccess: () => { form.current?.reset(); toast("Password changed"); } });
  const remove = useMutation({ mutationFn: (body: unknown) => api("auth/account", { method: "DELETE", body }), onSuccess: () => { navigate("/"); client.clear(); toast("Account deleted"); } });
  const errors = fieldErrors(password.error);
  if (!user) return null;
  return (
    <Page title="Account" intro={user.is_demo ? "This is a demo account." : user.email}>
      <div className="grid max-w-3xl gap-12">
        {!user.is_demo && (
          <form ref={form} className="max-w-sm space-y-5" onSubmit={(e) => { e.preventDefault(); password.mutate(Object.fromEntries(new FormData(e.currentTarget))); }}>
            <h2 className="text-2xl">Change password</h2>
            <TextField label="Current password" name="current" type="password" autoComplete="current-password" required error={errors.current} />
            <TextField label="New password" name="new" type="password" autoComplete="new-password" minLength={8} required error={errors.new} />
            {errors.detail && <ErrorNote error={password.error} />}
            <Button type="submit" busy={password.isPending}>Change password</Button>
          </form>
        )}
        <section className="border-t border-line pt-8"><h2 className="text-2xl">Delete account</h2><p className="mt-2 mb-4 max-w-prose text-mute">{user.role === "employer" ? "This removes your company, its jobs and every application to them." : "This removes your profile, resume and applications."} It can't be undone.</p><Button look="danger" onClick={() => setDeleting(true)}>Delete account</Button></section>
      </div>
      {deleting && (
        <Dialog title="Delete your account?" onClose={() => setDeleting(false)}>
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); remove.mutate(Object.fromEntries(new FormData(e.currentTarget))); }}>
            <p>Everything in it will be removed for good.</p>
            {!user.is_demo && <TextField label="Password" name="password" type="password" autoComplete="current-password" required error={fieldErrors(remove.error).password} />}
            <div className="flex justify-end gap-3"><Button look="plain" onClick={() => setDeleting(false)}>Keep account</Button><Button look="danger" type="submit" busy={remove.isPending}>Delete account</Button></div>
          </form>
        </Dialog>
      )}
    </Page>
  );
}
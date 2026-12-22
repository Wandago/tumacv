"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Center } from "@astryxdesign/core/Center";
import { VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Banner } from "@astryxdesign/core/Banner";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Spinner } from "@astryxdesign/core/Spinner";
import AuthSplit from "../../components/brand/AuthSplit";
import Accent from "../../components/brand/Accent";
import { LockIllustration } from "../../components/brand/Illustration";
import { BrandMark } from "../../lib/icons";
import { supabaseBrowser } from "../../lib/supabaseClient";

const MIN_PASSWORD = 6;

export default function ResetPassword() {
  const router = useRouter();
  // "checking" while the emailed link is being read, so a good link never
  // flashes the "expired" message first.
  const [link, setLink] = useState("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sb = supabaseBrowser();
    sb.auth
      .getSession()
      .then(({ data }) => setLink(data?.session ? "valid" : "expired"))
      .catch(() => setLink("expired"));
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => session && setLink("valid"));
    return () => sub?.subscription?.unsubscribe();
  }, []);

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD;
  const mismatch = confirm.length > 0 && password !== confirm;
  const canSave = password.length >= MIN_PASSWORD && password === confirm;

  async function save() {
    setErr("");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    setBusy(false);
    if (error) setErr(error.message);
    else router.push("/dashboard");
  }

  const heading = (title, sub) => (
    <VStack gap={2} hAlign="center">
      <BrandMark size={40} />
      <Heading level={1} type="display-3" justify="center">{title}</Heading>
      <Text color="secondary" justify="center" textWrap="balance">{sub}</Text>
    </VStack>
  );

  return (
    <AuthSplit
      headline={<>Fresh password, <Accent>same you.</Accent></>}
      points={["Your applications are safe", "Your credits are safe", "You'll be signed in when you're done"]}
      illustration={<LockIllustration size={200} float />}
    >
      {link === "checking" ? (
        <Center minHeight={320}>
          <Spinner size="lg" />
        </Center>
      ) : link === "expired" ? (
        <>
          {heading("This link has expired", "Reset links work once and only for a short time. Get a new one and open it from your email.")}
          <Card padding={6} elevation="low">
            <VStack gap={3}>
              <Button label="Send a new reset link" variant="primary" size="lg" width="100%" onClick={() => router.push("/login?mode=forgot")} />
              <Button label="Sign in instead" size="lg" width="100%" onClick={() => router.push("/login")} />
            </VStack>
          </Card>
        </>
      ) : (
        <>
          {heading("Set a new password", "Pick something you'll remember. At least 6 characters.")}
          <Card padding={6} elevation="low">
            <VStack
              as="form"
              gap={4}
              onSubmit={(e) => {
                e.preventDefault();
                if (canSave && !busy) save();
              }}
            >
              <TextInput
                type={show ? "text" : "password"}
                label="New password"
                value={password}
                onChange={setPassword}
                hasAutoFocus
                status={tooShort ? { type: "warning", message: `${MIN_PASSWORD - password.length} more to go.` } : undefined}
              />
              <TextInput
                type={show ? "text" : "password"}
                label="Type it again"
                value={confirm}
                onChange={setConfirm}
                status={mismatch ? { type: "error", message: "Passwords don't match yet." } : undefined}
              />
              <CheckboxInput label="Show passwords" size="sm" value={show} onChange={setShow} />
              {err && <Banner status="error" title={err} />}
              <Button type="submit" label="Save new password" variant="primary" size="lg" width="100%" isLoading={busy} isDisabled={!canSave} />
            </VStack>
          </Card>
        </>
      )}
    </AuthSplit>
  );
}

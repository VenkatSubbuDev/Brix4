import { startTransition, type FormEvent } from "react";

/**
 * Submit a form to a useActionState dispatcher without React 19's automatic form reset,
 * so the user keeps what they typed when the server returns an error.
 */
export function submitKeepingValues(dispatch: (fd: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // With the pressed button's own name and value, as a normal submit sends them.
    const fd = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(fd));
  };
}

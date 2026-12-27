'use client'

import { useCallback, useRef } from 'react'
import { ActionForm } from '@/components/admin/action-form'
import { CheckboxInput, FormGrid, SelectInput, TextInput } from '@/components/admin/fields'
import { SignupPhotoPicker } from '@/components/contractor/auth/signup-photo-picker'
import { CONTRACTOR_PROFESSIONS } from '@/lib/contractor-profession'
import { createContractorAction, type AdminActionState } from '@/app/admin/(panel)/panel-actions'

// Same fields as the contractor sign-up form, plus the admin-only "Activate immediately" option.
export function AddContractorForm({
  admins,
  defaultAddedBy,
}: {
  /** Only passed for super admins, who can choose the "Added By" admin. */
  admins?: { id: number; name: string; role: string }[]
  defaultAddedBy?: number
}) {
  const photoRef = useRef<Blob | null>(null)
  const action = useCallback((prev: AdminActionState, fd: FormData) => {
    if (photoRef.current) fd.set('photo', photoRef.current, 'photo.jpg')
    return createContractorAction(prev, fd)
  }, [])

  return (
    <ActionForm action={action} submitLabel="Create contractor">
      <SignupPhotoPicker onChange={(photo) => (photoRef.current = photo)} />
      <FormGrid>
        <TextInput label="Full name" name="name" required autoComplete="off" autoCapitalize="words" maxLength={120} className="sm:col-span-2" />
        <TextInput
          label="Mobile number"
          name="mobile"
          type="tel"
          required
          inputMode="numeric"
          pattern="[6-9][0-9]{9}"
          maxLength={10}
          hint="Used as the login username."
        />
        <SelectInput
          label="Contractor profile"
          name="profession"
          required
          defaultValue=""
          options={[{ value: '', label: 'Select profile' }, ...CONTRACTOR_PROFESSIONS]}
        />
        <TextInput label="City" name="city" autoCapitalize="words" maxLength={80} />
        <TextInput label="Area" name="area" autoCapitalize="words" maxLength={120} />
        <TextInput
          label="Referral code"
          name="referralCode"
          maxLength={30}
          autoCapitalize="characters"
          placeholder="e.g. RTS-C-00012 or mobile number"
          className="sm:col-span-2"
        />
        {admins && admins.length > 0 ? (
          <SelectInput
            label="Added By"
            name="addedByAdminId"
            required
            defaultValue={defaultAddedBy ? String(defaultAddedBy) : String(admins[0].id)}
            options={admins.map((a) => ({ value: a.id, label: a.role === 'super_admin' ? `${a.name} (Super Admin)` : a.name }))}
            hint="The admin this contractor belongs to."
            className="sm:col-span-2"
          />
        ) : null}
        <TextInput label="Create password" name="password" type="password" required autoComplete="new-password" />
        <TextInput label="Confirm password" name="confirm" type="password" required autoComplete="new-password" />
      </FormGrid>
      <p className="text-xs text-muted-foreground">
        Any password works, even the mobile number. The mobile number will be the username.
      </p>
      <CheckboxInput label="Activate immediately (skip approval)" name="activateNow" defaultChecked />
    </ActionForm>
  )
}

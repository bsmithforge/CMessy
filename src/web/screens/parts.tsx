// Every part of the interface on one page, for checking its look. Only exists while developing.
// The words here are examples, so they aren't translated.

import { PlusIcon, Trash2Icon } from 'lucide-react'
import { Button } from '../parts/button.tsx'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../parts/card.tsx'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../parts/dialog.tsx'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../parts/dropdown-menu.tsx'
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from '../parts/field.tsx'
import { Input } from '../parts/input.tsx'
import { Mark } from '../parts/mark.tsx'
import { Switch } from '../parts/switch.tsx'
import { ThemeMenu } from '../parts/theme-menu.tsx'

const brands = ['oklch(0.47 0.085 220)', '#b3261e', '#e9a23b', '#2f6b2f', '#6b4fa0', '#222222']

export default function Parts() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 p-6">
      <header className="flex items-center gap-3">
        <Mark className="size-9" />
        <h1 className="flex-1 text-2xl font-semibold tracking-tight">Parts</h1>
        {brands.map(brand => (
          <button
            key={brand}
            type="button"
            aria-label={`Use ${brand} as the brand colour`}
            className="size-6 rounded-full"
            style={{ background: brand }}
            onClick={() => document.documentElement.style.setProperty('--brand', brand)}
          />
        ))}
        <ThemeMenu />
      </header>

      <section className="flex flex-wrap items-center gap-2">
        <Button>
          <PlusIcon data-icon="inline-start" />
          New song
        </Button>
        <Button variant="outline">Outline</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="destructive">
          <Trash2Icon data-icon="inline-start" />
          Delete
        </Button>
        <Button variant="link">Link</Button>
        <Button disabled>Disabled</Button>
      </section>

      <div className="grid items-start gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Harbour lights</CardTitle>
            <CardDescription>A song, started in November</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="title">Title</FieldLabel>
                <Input id="title" defaultValue="Harbour lights" />
                <FieldDescription>Everything needs one. The rest can wait.</FieldDescription>
              </Field>
              <Field data-invalid>
                <FieldLabel htmlFor="tempo">Tempo</FieldLabel>
                <Input id="tempo" defaultValue="fast" aria-invalid aria-describedby="tempo-error" />
                <FieldError id="tempo-error">Tempo must be a number, such as 120.</FieldError>
              </Field>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="finished">Finished</FieldLabel>
                  <FieldDescription>Ready to record</FieldDescription>
                </FieldContent>
                <Switch id="finished" defaultChecked />
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="justify-end gap-2">
            <Button variant="ghost">Cancel</Button>
            <Button>Save</Button>
          </CardFooter>
        </Card>

        <div className="flex flex-col items-start gap-3">
          <Dialog>
            <DialogTrigger render={<Button variant="outline" />}>Open a dialog</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete Harbour lights?</DialogTitle>
                <DialogDescription>It goes to the trash for 30 days, and can be restored from there.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button variant="outline" />}>Keep it</DialogClose>
                <Button variant="destructive">Delete</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>Open a menu</DropdownMenuTrigger>
            <DropdownMenuContent className="w-48">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Harbour lights</DropdownMenuLabel>
                <DropdownMenuItem>Rename</DropdownMenuItem>
                <DropdownMenuItem>Copy link</DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive">
                <Trash2Icon />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </main>
  )
}

# Files

Images and other uploads.

## Storage

Files go through a small set of actions: store, fetch, delete, check, list, and produce an address. There is one version for a local folder and others for S3-compatible storage. The rest of the app never knows which is in use. Details about each file, such as its name, size, type and description, are in the database.

## Uploading

With a local folder, the browser sends the file to the app. With cloud storage, it goes straight to storage:

1. The app checks the request and creates a "waiting" record and a short-lived upload address.
2. The browser uploads the file.
3. The browser tells the app it has finished.
4. The app checks the size and type of what actually arrived, then marks it ready.

An upload address still works until it expires, so someone could replace the file after it was checked. They solved this by copying the checked file to a new address that was never given out. Unfinished uploads are cleaned up later.

The default limit is 50 MB. SVG files are refused by default, because they can contain scripts. Each image or file field can allow only certain types.

## The library

It has folders, search by name, filters by type, several uploads at once with retry, and a details panel for a name, alt text and caption. Images can be cropped, as a copy or a replacement, and given a focal point that stays visible when cropped automatically. Replacing a file keeps its address, so every place it appears is updated.

When an image is placed in an entry, its alt text and caption are copied there and can be changed for that use. Changing the library's version later doesn't rewrite old entries.

## Where a file is used

Each file lists the entries that use it, and deleting one that is in use warns first. The answer comes from an index that is updated when entries are saved.

This turned into a large subsystem, with a work queue, repair jobs and checks for drift. Most of that comes from supporting every plugin's own block format, installs that existed before the index, and hosts that stop work after a few seconds.

## For PocketOrganizer

**Same idea**

- One small storage layer, with a local folder first.
- Uploads are checked by content, not by name.
- Uploads go straight from browser to storage when we reach Vercel.

**Different on purpose**

- 25 MB by default.
- No cropping, folders or focal points in version 1.
- Opening a file needs a sign-in, unless it was part of something sent. Those also get a public address, long and unguessable.

**Worth adding**

- **Warn before deleting a file in use.** Our `links` table can also record files, updated in the same transaction as the save. With one content format and one server, we don't need the machinery above.
- **Keep files that a send used.** The exact copy of a send is only exact if its images still exist. Deleting such a file should be blocked, or need a clear confirmation.
- **Refuse SVG** by default, including for logos, or convert them to PNG.
- **Copy alt text into each use**, and ask for it when an image is added. Alt text varies by language, so it belongs with the text.
- **Follow the "copy after checking" rule** when direct uploads arrive.

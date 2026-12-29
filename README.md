# Little Orbits

Open [site/index.html](site/index.html) in a browser. It works offline. The sample contains 27 fictional, silent photo films. See [artwork and generation prompts](ARTWORK.md).

Scroll, swipe sideways or use the arrow keys to move along the timeline. Select a year to jump to it. A group of nearby videos has a memory count. Select the count or a highlighted year to explore the stars, then hover to preview and click to play. On a touchscreen, tap a star to preview it and tap again to play. Escape returns to the previous view. The heart saves a favourite in this browser. The grid shows every film matching the current filters.

## Personalise the archive

Open **Family settings** using the sliders in the top right.

1. Enter an archive title or leave it blank to use the names. A home location appears above the title if supplied.
2. Rename, add or remove people. Only the name is required. Age is a manually updated number of whole years, including zero. Gender and location are free text. Hover over a person's filter to see their details. The age belongs to their profile and stays the same across recordings.
3. Expand **Edit a memory** to change a caption, enter where the film was recorded and tick everyone in it. Untagged videos stay in **All memories**. Removing a person clears their tags and keeps the videos.
4. **Save changes** applies the edits in this browser at this page address. **Reset to file** loads the original details into the form. Save to confirm the reset or close the panel to cancel.

**Download JSON** saves the current form as `family.json`, including the catalogue and media paths. Keep the videos and posters separately. Download before rebuilding from a different catalogue or clearing browser storage. A changed catalogue takes precedence over browser edits. To use the changes on another device, rebuild from the downloaded file and copy the private archive with its media.

## Make a family archive

1. Place `family.json` in the project root. Start from a download or use this one-film example.

   ```json
   {
     "media": "media/",
     "featured": "rock-pools",
     "family": {
       "title": "The Bell family",
       "location": "Leeds",
       "members": [
         { "id": "person-1", "name": "Alex", "age": 8, "gender": "Boy", "location": "York" },
         { "id": "person-2", "name": "Jo" }
       ]
     },
     "memories": [
       {
         "id": "rock-pools",
         "title": "Rock pools",
         "date": "2025-07-19",
         "people": ["person-1", "person-2"],
         "location": "Whitby",
         "seconds": 84
       }
     ]
   }
   ```

   Give each person and each film a unique, stable ID using ASCII letters, digits, underscores or hyphens. The person ID `all` is reserved. Include at least one person. For each film, list the matching member IDs in `people`, or use `[]` for an untagged film. Set `featured` to the ID of the opening film. Blood sorts films by date. Older catalogues with `who` still work.

2. Put a browser-compatible MP4 and matching WebP poster in `private/media/`. For this example the files are `rock-pools.mp4` and `rock-pools.webp`. When adapting a [demo catalogue](sample.json), change `media` from `sample/` to `media/` and replace the demo memories and featured ID with your own. To keep the demo films for a trial build, leave `sample/` as it is and copy `site/sample/` to `private/sample/`.

   With FFmpeg on your PATH, these example commands make a playback copy and poster, keeping the original separate. Replace `input.mov` with your file. Use the duration in seconds from the last command, rounded to a whole number.

   ```powershell
   New-Item -ItemType Directory -Force private/media
   ffmpeg -n -i input.mov -map 0:v:0 -map '0:a:0?' -map_metadata -1 -c:v libx264 -crf 21 -pix_fmt yuv420p -c:a aac -movflags +faststart private/media/rock-pools.mp4
   ffmpeg -n -ss 1 -i private/media/rock-pools.mp4 -frames:v 1 -vf "scale=1280:-2" -quality 87 private/media/rock-pools.webp
   ffprobe -v error -show_entries format=duration -of csv=p=0 private/media/rock-pools.mp4
   ```

3. From the package root, run `blood run -- family.json`. Open `private/index.html` and check the film. Rerun after changing the catalogue or site assets. For an existing authenticated CDN, you can also set `media` to an HTTPS base URL such as `https://media.example.org/family/` with a trailing slash. Both files use that prefix.

The family catalogue and `private/` are ignored by Git. Anyone with the generated HTML or JSON can read all included profile details, locations, dates and titles. The local page has no login. Keep these files private and back up the catalogue and original recordings separately.

## Optional private S3 and CloudFront delivery

[aws/media.json](aws/media.json) is a CloudFormation template for a private bucket and a CloudFront distribution. [Origin access control](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html) lets the distribution read only the bucket's `media/` prefix. Viewer requests require signatures from a [trusted key group](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-trusted-signers.html). The HTML stays on your computer. This is an optional deployment that can incur AWS charges. Check the [S3](https://aws.amazon.com/s3/pricing/) and [CloudFront](https://aws.amazon.com/cloudfront/pricing/) pricing for your usage before deploying.

Use PowerShell 7 and a configured AWS CLI v2. Set up a CloudFront public key following the trusted key group guide. The stack creates the group. Keep the corresponding private PEM outside the project and bucket. Set `$publicKeyId` to the uploaded key's ID and `$privateKey` to the local path of the private PEM. Use the same AWS region for all the following commands.

```powershell
aws cloudformation deploy --template-file aws/media.json --stack-name little-orbits --parameter-overrides "PublicKeyId=$publicKeyId"
aws cloudformation describe-stacks --stack-name little-orbits --query 'Stacks[0].Outputs' --output table
```

Set `$bucket` and `$domain` to the corresponding `Bucket` and `Domain` outputs. Leave the catalogue prefix at `media/` and build the family page as above. Test with a sample film first. Review the dry run before uploading. Only put files intended for delivery in `private/media/`.

```powershell
aws s3 sync private/media/ "s3://$bucket/media/" --exclude '*' --include '*.mp4' --include '*.webp' --dryrun
aws s3 sync private/media/ "s3://$bucket/media/" --exclude '*' --include '*.mp4' --include '*.webp'
./aws/sign.ps1 -Domain $domain -PublicKeyId $publicKeyId -PrivateKey $privateKey
```

Open `private/viewer.html`. The helper uses [AWS CLI CloudFront signing](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/sign.html) for individual one-hour links. Anyone holding the links can access the files until expiry. Run the helper again and reload to renew. Keep this viewer local. Before uploading personal material, verify an unsigned URL such as `https://YOUR_DOMAIN/media/rock-pools.mp4` returns 403 while the signed viewer plays the clip.

Use new IDs for replacement videos to avoid cached copies. The sync command leaves removed objects in the bucket. The stack retains the bucket on deletion, so storage charges may continue.

## Development

Built with Blood 0.0.26. [archive.blood](archive.blood) validates the catalogue and renders the chronological cards and year buttons. [main.blood](main.blood) writes the static page using [archive.html](archive.html). Edit the template and `site/assets/` sources. The browser uses plain CSS and JavaScript for animation, media and input. No frontend package manager is needed.

```powershell
blood check
blood test
blood lint
blood run
```

The last command regenerates `site/index.html` using only the sample catalogue. To preview over localhost, run `python -m http.server 8731 --bind 127.0.0.1 --directory site` and open [the preview](http://127.0.0.1:8731/).

With the preview server running, open the [family editor checks](http://127.0.0.1:8731/tests/family.html) and [grouped memory checks](http://127.0.0.1:8731/tests/galaxy.html) to exercise the sample in desktop and phone-sized frames.

If Blood on Windows cannot launch Clang directly, the following uses its VM tests and builds the same native program with the PowerShell script generated by Blood. Run from the package root with Blood, Clang and the Visual C++ build tools installed.

```powershell
$env:BLOOD_CACHE_DIR = Join-Path $env:TEMP 'blood-cache'
blood check
blood test --engine vm
blood lint
New-Item -ItemType Directory -Force .blood | Out-Null
blood build --emit ir -o .blood/archive-ir
& ./.blood/archive-ir/bootstrap.ps1
& ./.blood/archive-ir/blood0.exe
# For your own catalogue, run this instead of the last line
& ./.blood/archive-ir/blood0.exe family.json
```

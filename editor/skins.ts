// The colours of Gitea's own light and dark themes (MIT, https://github.com/go-gitea/gitea), on Orca's names.
// The same palettes are in `themes/`, for the whole of Orca.
export type Skin = 'orca' | 'gitea' | 'gitea-light' | 'gitea-dark'
export const SKINS: [Skin, string, string][] = [
  ['orca', '跟隨 Orca', 'monitor'],
  ['gitea', 'Gitea（自動深淺）', 'tea'],
  ['gitea-light', 'Gitea 淺色', 'sun'],
  ['gitea-dark', 'Gitea 深色', 'moon']
]

/** The look to draw now: `gitea` follows whether Orca is light or dark. */
export const resolveSkin = (skin: Skin, dark: boolean): Skin => (skin === 'gitea' ? (dark ? 'gitea-dark' : 'gitea-light') : skin)

export const palettes = `
body[data-skin=gitea-light]{color-scheme:light;--orca-background:#ffffff;--orca-foreground:#181c21;--orca-card:#ffffff;--orca-card-foreground:#181c21;--orca-popover:#ffffff;--orca-popover-foreground:#181c21;--orca-primary:#4183c4;--orca-primary-foreground:#ffffff;--orca-secondary:#f1f3f5;--orca-secondary-foreground:#181c21;--orca-muted:#f1f3f5;--orca-muted-foreground:#41464c;--orca-accent:#f2f2f3;--orca-accent-foreground:#181c21;--orca-destructive:#db2828;--orca-border:#d0d7de;--orca-input:#b5bbc1;--orca-ring:#4183c4;--nav:#f7f8f9;--head:#f1f3f5;--good:#1a7f37;--bad:#c02020;--warn:#a34700;--violet:#8a2bb0;--solidgood:#1f8a3b;--solidbad:#c92a2a;--solidviolet:#8e44ad;--add:#dafbe1;--rem:#ffebe9;--link:#2f6ba6;}
body[data-skin=gitea-dark]{color-scheme:dark;--orca-background:#1e1f20;--orca-foreground:#d3d4d5;--orca-card:#161718;--orca-card-foreground:#d3d4d5;--orca-popover:#191a1c;--orca-popover-foreground:#d3d4d5;--orca-primary:#4183c4;--orca-primary-foreground:#ffffff;--orca-secondary:#1a1c1e;--orca-secondary-foreground:#d3d4d5;--orca-muted:#27292d;--orca-muted-foreground:#acadb0;--orca-accent:#333435;--orca-accent-foreground:#d3d4d5;--orca-destructive:#d65150;--orca-border:#3f4248;--orca-input:#585b60;--orca-ring:#4183c4;--nav:#18191b;--head:#1a1c1e;--good:#87ab63;--bad:#e0706f;--warn:#cc9903;--violet:#c07ad8;--solidgood:#567239;--solidbad:#b83c3b;--solidviolet:#8e44ad;--add:#1a2c1f;--rem:#342222;--link:#7fb0dc;}
`

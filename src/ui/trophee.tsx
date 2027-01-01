// Trophées des succès. Le métal se lit à la couleur et à la forme : coupe simple, coupe à anses, coupe à anses ornée d'une roue de train.
import { METAL, type Metal } from '../core/succes';

const TON = [['#c98452', '#8d4f26', '#edb98f'], ['#9aa6b6', '#5b6777', '#dfe6ee'], ['#f5b921', '#b57a00', '#ffe79a']];
export const Trophee = ({ m, on = true, s = 24, muet = false }: { m: Metal; on?: boolean; s?: number; muet?: boolean }) => {
  const [f, t, r] = TON[m]; return <svg viewBox="0 0 24 24" width={s} height={s} class={`trophee${on ? ' on' : ''}`} style={on ? { '--f': f, '--t': t, '--r': r } : undefined} role={muet ? undefined : 'img'} aria-hidden={muet || undefined} aria-label={muet ? undefined : METAL[m]}>
    {m > 0 && <path class="anse" d="M7 5H3.9v1.6A3.6 3.6 0 0 0 7.6 10.2M17 5h3.1v1.6a3.6 3.6 0 0 1-3.7 3.6" />}
    <path d="M10.9 13h2.2v3.6h-2.2zM8.3 16.6h7.4l.7 2.3H7.6zM6.6 18.9h10.8v2.3H6.6z" /><path d="M6.8 2.8h10.4v5.4a5.2 5.2 0 0 1-10.4 0z" />
    {m < 2 ? <path class="lueur" d="M8.9 4.6v3.6c0 1 .4 1.8 1 2.4" /> : <><circle class="lueur" cx="12" cy="7.7" r="2.7" /><path class="lueur" d="M12 5v5.4M9.3 7.7h5.4" /></>}</svg>;
};

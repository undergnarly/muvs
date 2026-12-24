import { albumGlassStyle, ALBUM_GLASS_PRESET, GLASS_CHANNEL_SCALES } from '../../utils/albumGlassOptics';
import { observeGlass } from '../../utils/observeGlass';

// Standalone game document: share the album material without mounting React.
export function glass(player) {
    const panel=player.querySelector('.ap');
    for(const [key,value] of Object.entries(albumGlassStyle)) player.style.setProperty(key,value);
    observeGlass(panel,({width,height,href})=>{
        // Only the in-memory displacement map and numeric preset values enter this SVG.
        const channels=['red','green','blue'].map((name,i)=>{
            const matrix=Array.from({length:20},(_,j)=>j===6*i||j===18?1:0).join(' ');
            return `<feDisplacementMap in="soft" in2="bevel" scale="${GLASS_CHANNEL_SCALES[i]}"
                xChannelSelector="R" yChannelSelector="G" result="bent${i}"/>
                <feColorMatrix in="bent${i}" type="matrix" values="${matrix}" result="${name}"/>`;
        });
        panel.innerHTML=`<svg focusable="false"><defs>
            <filter id="river-glass" x="0" y="0" width="${width}" height="${height}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
                <feImage href="${href}" width="${width}" height="${height}" preserveAspectRatio="none" result="bevel"/>
                <feGaussianBlur in="SourceGraphic" stdDeviation="${ALBUM_GLASS_PRESET.blurAmount*18}" result="soft"/>
                ${channels.join('')}
                <feComposite in="red" in2="green" operator="arithmetic" k2="1" k3="1" result="rg"/>
                <feComposite in="rg" in2="blue" operator="arithmetic" k2="1" k3="1"/>
            </filter></defs></svg>`;
        panel.style.setProperty('--ap-glass-filter','url("#river-glass")');
        panel.classList.add('ap--refractive');
    });
}

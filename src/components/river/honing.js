import { beat, drop, windowSec } from './rhythm.js';
import { ease } from './current.js';

// An unranked count-in. One pass per bar, then one every two beats.
export const strokes=Array.from({length:22},(_,i)=>(i<6?8+i*4:32+(i-6)*2)*beat);
export function honing(){
    return {
        hits:0,index:0,now:0,last:-Infinity,missed:-Infinity,cut:-Infinity,
        get next(){return strokes[this.index]??Infinity;},
        advance(t){
            if(t<this.now-.05 || t>this.now+.8){
                this.index=0;this.hits=0;
                this.last=this.missed=this.cut=-Infinity;
            }
            this.now=t;
            while(t>this.next+windowSec){
                if(Number.isFinite(this.last))this.missed=this.next+windowSec;
                this.index++;
            }
        },
        tap(t){
            this.advance(t);
            if(t>=drop || !Number.isFinite(this.next) || t-this.last<.22)return false;
            this.last=t;
            if(Math.abs(t-this.next)>windowSec){
                this.missed=t;
                return false;
            }
            this.index++;this.hits++;this.cut=t;
            return true;
        },
    };
}

export function errorStrength(age){
    return age<0 || age>.255?0:ease(0,.038,age)*(1-ease(.038,.255,age));
}

import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {ease} from './current';

// A worn central boulder and two smaller outcrops, rooted at the
// collision coordinate. All three share the water reflection pass.
function outcrop(seed){
    const pieces=[];
    for(const [x,z,size] of [[0,0,1],[-.68,.34,.42],[.67,-.11,.5]]){
        const geo=new T.IcosahedronGeometry(1,1),p=geo.attributes.position;
        for(let i=0;i<p.count;i++){
            const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
            const wear=.93+.085*Math.sin(4*a+7*c+9*b+seed);
            p.setXYZ(i,x+size*(a*wear+b*.13),size*(b*wear+.18*a-.075),z+size*c*wear*.86);
        }
        geo.computeVertexNormals();
        pieces.push(geo);
    }
    const geometry=mergeGeometries(pieces);
    pieces.forEach(g=>g.dispose());
    return geometry;
}

export function shoals(scene,u,path,game){
    const meshes=game.course.map((rock,i)=>{
        const material=new T.ShaderMaterial({
            transparent:true,side:T.DoubleSide,forceSinglePass:true,
            uniforms:{grain:u.grain,fade:{value:0}},
            vertexShader:`
                varying vec3 pos;
                varying float shade;
                void main(){
                    pos=position;
                    shade=dot(normal,normalize(vec3(-.52,.81,.44)));
                    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
                }`,
            fragmentShader:`
                uniform sampler2D grain;
                uniform float fade;
                varying vec3 pos;
                varying float shade;
                void main(){
                    if(pos.y<0.)discard;
                    vec2 uv=pos.xy+pos.z*vec2(.27,.33);
                    float wash=texture2D(grain,uv*.13).r;
                    float flecks=texture2D(grain,uv*1.8).r;
                    float ink=.26+.19*shade+.24*pos.y+.38*(wash-.5)+.29*(flecks-.5);
                    float rim=1.-smoothstep(.023,.064,pos.y+.021*flecks);
                    vec3 color=mix(vec3(.091,.08,.09),vec3(.77,.78,.79),ink);
                    gl_FragColor=vec4(mix(color,vec3(.92,.88,.85),rim*.88),fade);
                }`,
        });
        const mesh=new T.Mesh(outcrop(i),material);
        mesh.position.set(path(rock.at)+rock.lane*2.45,0,-rock.at);
        mesh.scale.set(rock.radius,rock.height,rock.radius);
        scene.add(mesh);
        return mesh;
    });
    return (s,visibility)=>{
        for(const [i,rock] of game.course.entries()){
            const mesh=meshes[i], ahead=rock.at-s;
            const fade=visibility*ease(-8,-4,ahead)*(1-ease(9,26,ahead));
            mesh.visible=fade>.005;
            mesh.renderOrder=ahead<0?205:193;
            mesh.material.uniforms.fade.value=fade;
        }
    };
}

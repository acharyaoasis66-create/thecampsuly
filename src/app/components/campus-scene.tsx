import { BookOpenCheck, Compass, MessageCircle, UsersRound } from "lucide-react";

export interface CampusSceneProps {
  readonly className?: string;
}

export function CampusScene({ className = "" }: CampusSceneProps) {
  return (
    <div
      className={`campus-scene ${className}`.trim()}
      role="img"
      aria-label="A layered illustration of student groups, shared ideas, and campus discovery"
    >
      <div className="campus-scene-stage" aria-hidden="true">
        <div className="campus-scene-ground" />
        <div className="campus-scene-card campus-scene-community">
          <span className="campus-scene-card-icon"><UsersRound size={20} /></span>
          <span className="campus-scene-card-label">Find your people</span>
          <span className="campus-scene-card-title">The open<br />commons</span>
          <span className="campus-scene-dot-row"><i /><i /><i /><b>+ more</b></span>
        </div>
        <div className="campus-scene-card campus-scene-notes">
          <span className="campus-scene-card-icon"><BookOpenCheck size={18} /></span>
          <span className="campus-scene-card-label">Ideas in motion</span>
          <span className="campus-scene-note-line" />
          <span className="campus-scene-note-line campus-scene-note-short" />
          <span className="campus-scene-note-tag">STUDY TOGETHER</span>
        </div>
        <div className="campus-scene-card campus-scene-discovery">
          <span className="campus-scene-discovery-icon"><Compass size={17} /></span>
          <span>What&apos;s happening?</span>
          <MessageCircle size={16} />
        </div>
        <div className="campus-scene-stamp">C</div>
      </div>
    </div>
  );
}

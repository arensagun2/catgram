export default function PostSkeleton() {
  return (
    <div className="post post--feed post--skeleton is-revealed" aria-hidden="true">
      <div className="post__media">
        <div className="skeleton skeleton--media" />
      </div>
      <div className="post__side">
        <div className="post__header">
          <span className="skeleton skeleton--avatar" />
          <div className="post__byline">
            <span className="skeleton skeleton--line" style={{ width: 140 }} />
            <span className="skeleton skeleton--line short" style={{ width: 90 }} />
          </div>
        </div>
        <div className="post__content">
          <span className="skeleton skeleton--line" style={{ width: '40%', height: 22 }} />
          <span className="skeleton skeleton--line" />
          <span className="skeleton skeleton--line short" />
        </div>
      </div>
    </div>
  )
}

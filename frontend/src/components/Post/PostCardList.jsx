import Card from "../Card";

export default function PostCardList({ isPending, data, searchData }) {
  return !isPending ? (
    data && data.result.posts.length !== 0 ? (
      data.result.posts.map((post) => (
        <Card
          key={post._id}
          bodyFont="archivo"
          headerBgColor={"gray"}
          headerTextColor="black"
          heading={`${post.author?.name}`}
          isPostCard={true}
          post={post}
          searchData={searchData}
        />
      ))
    ) : (
      <Card bodyFont="archivo">
        <i>
          Sorry!
          <br />
          <br />
          <b className="underline">
            There's currently no blogs published yet...
          </b>
        </i>
      </Card>
    )
  ) : (
    <Card bodyFont="archivo" isPending={isPending}/>
  );
}

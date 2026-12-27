# frozen_string_literal: true

RSpec.describe "SnapApp Image Editor" do
  fab!(:current_user) do
    Fabricate(
      :user,
      refresh_auto_groups: true,
      composition_mode: UserOption.composition_mode_types[:markdown],
    )
  end
  fab!(:writer) do
    Fabricate(
      :user,
      refresh_auto_groups: true,
      composition_mode: UserOption.composition_mode_types[:rich],
    )
  end

  let(:composer) { PageObjects::Components::Composer.new }

  let(:logo) { file_from_fixtures("logo.png", "images").path }
  let(:photo) { file_from_fixtures("logo.jpg", "images").path }
  let(:animation) { file_from_fixtures("animated.gif", "images").path }

  before { upload_theme_or_component }

  # The editor lives in its own shadow root, so the test presses its buttons there.
  def in_editor(script)
    page.evaluate_script(<<~JS)
      (() => {
        const host = [...document.body.children].find((node) => node.shadowRoot?.querySelector("dialog"));
        const editor = host?.shadowRoot.querySelector("dialog > div")?.shadowRoot;
        const button = (label) => [...editor.querySelectorAll("button")].find((node) => (node.getAttribute("aria-label") || node.textContent).trim() === label);
        #{script}
      })()
    JS
  end

  def press(label)
    try_until_success { expect(in_editor("return !!editor && !!button('#{label}');")).to eq(true) }
    in_editor("button('#{label}').click(); return true;")
  end

  def expect_editor_closed
    try_until_success { expect(in_editor("return !editor;")).to eq(true) }
  end

  def turn_and_save
    press("Crop")
    press("Rotate")
    press("Done")
    expect_editor_closed
  end

  def attach(*paths)
    attach_file("file-uploader", paths, make_visible: true)
    expect(composer).to have_no_in_progress_uploads
  end

  def uploads_in(text)
    text.scan(%r{upload://\w+\.\w+})
  end

  def upload_of(address)
    Upload.find_by(sha1: Upload.sha1_from_short_url(address))
  end

  context "with the Markdown editor" do
    before do
      sign_in(current_user)
      visit "/new-topic"
      expect(composer).to be_opened
    end

    it "turns an image and puts the new upload in the place of the old one" do
      attach(logo)
      expect(page).to have_css(".d-editor-preview .snapapp-edit-image", text: "Edit image")
      old = uploads_in(composer.composer_input.value).first

      find(".d-editor-preview .snapapp-edit-image").click
      turn_and_save

      try_until_success { expect(uploads_in(composer.composer_input.value).first).not_to eq(old) }
      new = uploads_in(composer.composer_input.value)
      expect(new.size).to eq(1)
      expect(composer.composer_input.value).to match(/\A!\[\w*logo\|\d+x\d+\]\(upload:/)
      expect([upload_of(new.first).width, upload_of(new.first).height]).to eq(
        [upload_of(old).height, upload_of(old).width],
      )
    end

    it "edits the image whose button was pressed and leaves the others alone" do
      attach(logo)
      attach(photo)
      expect(page).to have_css(".d-editor-preview .snapapp-edit-image", count: 2)
      before = uploads_in(composer.composer_input.value)

      all(".d-editor-preview .snapapp-edit-image")[1].click
      turn_and_save

      try_until_success { expect(uploads_in(composer.composer_input.value)).not_to eq(before) }
      after = uploads_in(composer.composer_input.value)
      expect(after.first).to eq(before.first)
      expect(upload_of(after.second).extension).to match(/jpe?g/)
    end

    it "changes nothing when the writer cancels" do
      attach(logo)
      before = composer.composer_input.value

      find(".d-editor-preview .snapapp-edit-image").click
      press("Cancel")
      expect_editor_closed

      expect(composer.composer_input.value).to eq(before)
      expect(composer).to be_opened
    end

    it "offers nothing on an animation" do
      attach(animation)
      expect(page).to have_css(".d-editor-preview .delete-image-button")
      expect(page).to have_no_css(".d-editor-preview .snapapp-edit-image")
    end
  end

  context "with the rich text editor" do
    before do
      sign_in(writer)
      visit "/new-topic"
      expect(composer).to be_opened
    end

    it "turns the selected image, and the post is published with the new one" do
      composer.fill_title("How to read the invoice screen")
      composer.focus
      composer.type_content("The amount is at the top of this screen.")
      attach(logo)
      image = ".composer-image-node img[data-orig-src]"
      expect(composer.rich_editor).to have_css(image, count: 1)
      old = composer.rich_editor.find(image)["data-orig-src"]

      composer.rich_editor.find(image).click
      composer.rich_editor.find(".snapapp-edit-image").click
      turn_and_save

      expect(composer.rich_editor).to have_no_css("img[data-orig-src='#{old}']")
      new = composer.rich_editor.find(image)["data-orig-src"]
      expect([upload_of(new).width, upload_of(new).height]).to eq(
        [upload_of(old).height, upload_of(old).width],
      )

      composer.create
      expect(page).to have_css(".topic-post .cooked img")
      expect(Post.last.raw).to include(new)
      expect(Post.last.raw).not_to include(old)
    end
  end
end
